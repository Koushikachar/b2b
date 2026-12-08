-- D2H Select becomes a second shop (owner request, 2026-12-08). Each shop has
-- its own cart, checkout minimum, orders and order numbers; the wallet is
-- shared. Old orders keep their D2H- numbers. New Core orders are DCORE-…
-- (same counter), Select orders DSELECT-100001 onwards.

alter table public.stores
  add column if not exists min_order_value numeric(12, 2) not null default 3000,
  add column if not exists order_prefix text not null default 'DCORE',
  add column if not exists order_sequence text;
create sequence if not exists public.order_reference_seq_select start with 100001;
update public.stores set min_order_value = 3000, order_prefix = 'DCORE', order_sequence = 'public.order_reference_seq'
 where slug = 'd2h-core';
update public.stores set min_order_value = 6000, order_prefix = 'DSELECT', order_sequence = 'public.order_reference_seq_select'
 where slug = 'd2h-select';

-- Orders and cart lines know their shop. Old rows are all Core.
update public.orders set store_id = (select id from public.stores where slug = 'd2h-core') where store_id is null;
update public.cart_items ci set store_id = coalesce(p.store_id, (select id from public.stores where slug = 'd2h-core'))
  from public.products p where p.id = ci.product_id and ci.store_id is distinct from coalesce(p.store_id, (select id from public.stores where slug = 'd2h-core'));

create or replace function internal.cart_item_store()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A cart line always belongs to its product's shop (never the client's say).
  new.store_id := coalesce((select store_id from public.products where id = new.product_id),
                           (select id from public.stores where slug = 'd2h-core'));
  return new;
end;
$$;
drop trigger if exists cart_item_store on public.cart_items;
create trigger cart_item_store before insert or update of product_id, store_id on public.cart_items
  for each row execute function internal.cart_item_store();

CREATE OR REPLACE FUNCTION internal.assign_order_reference()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $$
declare
  v_prefix text;
  v_seq text;
begin
  if new.store_id is null then
    new.store_id := (select id from public.stores where slug = 'd2h-core');
  end if;
  if new.reference is null or new.reference = '' then
    select order_prefix, order_sequence into v_prefix, v_seq from public.stores where id = new.store_id;
    new.reference := coalesce(v_prefix, 'DCORE') || '-'
      || lpad(nextval(coalesce(v_seq, 'public.order_reference_seq'))::text, 6, '0');
  end if;
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION internal.guard_paid_amount()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $$
begin
  if current_setting('app.order_items_edit', true) = 'on' then
    return new;
  end if;
  if new.store_id is distinct from old.store_id and (select auth.uid()) is not null and not internal.is_admin() then
    raise exception 'The shop of an order cannot be changed';
  end if;
  if (new.paid_amount is distinct from old.paid_amount or new.refund_due is distinct from old.refund_due)
     and (select auth.uid()) is not null and not internal.is_admin() then
    raise exception 'paid_amount and refund_due cannot be changed directly';
  end if;
  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    new.paid_amount := internal.order_due(new);
  elsif old.payment_status = 'paid' and new.payment_status is distinct from 'paid' then
    new.paid_amount := null; -- "paid" was undone
  end if;
  return new;
end;
$$;

-- Checkout gains the shop (p_store_id); the old 4-argument form is replaced.
drop function if exists public.create_orders_from_cart(jsonb, text, uuid, boolean);
CREATE OR REPLACE FUNCTION public.create_orders_from_cart(p_delivery jsonb, p_buyer_note text DEFAULT NULL::text, p_idempotency_key uuid DEFAULT NULL::uuid, p_use_wallet boolean DEFAULT false, p_store_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $$
declare
  v_uid uuid := (select auth.uid());
  -- The shop being checked out (Core when not given: the old checkout form).
  v_store public.stores%rowtype;
  v_existing jsonb;
  v_orders jsonb := '[]'::jsonb;
  v_skipped integer := 0;
  -- Validated line buffers (one entry per orderable cart line).
  v_products uuid[] := '{}';
  v_variants uuid[] := '{}';
  v_quantities integer[] := '{}';
  v_prices numeric[] := '{}';
  v_titles text[] := '{}';
  v_units text[] := '{}';
  v_variant_labels text[] := '{}';
  v_suppliers uuid[] := '{}';
  v_gst_rates numeric[] := '{}';
  v_line_total numeric(12, 2);
  v_cart_total numeric(12, 2) := 0;
  rec record;
  s uuid;
  i integer;
  v_group_subtotal numeric(12, 2);
  v_group_gst_gross numeric;
  v_group_gst numeric(12, 2);
  v_group_items integer;
  v_coupon public.coupons%rowtype;
  v_coupon_id uuid;
  v_discount numeric(12, 2) := 0;
  v_order_id uuid;
  v_reference text;
  v_wallet_left numeric(12, 2) := 0;
  v_wallet_use numeric(12, 2);
begin
  if v_uid is null then
    raise exception 'You must be signed in to place an order';
  end if;
  if p_idempotency_key is null then
    raise exception 'Missing checkout request id';
  end if;

  -- Delivery snapshot validation (mirrors lib/orders/delivery.ts).
  if coalesce(p_delivery->>'fullName', '') = ''
     or coalesce(p_delivery->>'phone', '') = ''
     or coalesce(p_delivery->>'line1', '') = ''
     or coalesce(p_delivery->>'city', '') = ''
     or coalesce(p_delivery->>'state', '') = ''
     or coalesce(p_delivery->>'pincode', '') = ''
     or char_length(coalesce(p_delivery->>'fullName', '')) > 80
     or char_length(coalesce(p_delivery->>'line1', '')) > 200
     or char_length(coalesce(p_delivery->>'line2', '')) > 200
     or char_length(coalesce(p_delivery->>'city', '')) > 80
     or char_length(coalesce(p_delivery->>'state', '')) > 80
     or char_length(coalesce(p_delivery->>'instructions', '')) > 500 then
    raise exception 'Delivery address is incomplete or invalid';
  end if;
  if p_delivery->>'phone' !~ '^[6-9][0-9]{9}$' then
    raise exception 'Invalid phone number';
  end if;
  if p_delivery->>'pincode' !~ '^[1-9][0-9]{5}$' then
    raise exception 'Invalid PIN code';
  end if;

  select * into v_store from public.stores
   where id = coalesce(p_store_id, (select id from public.stores where slug = 'd2h-core'))
     and status = 'active' and storefront_open;
  if not found then
    raise exception 'This shop is not open';
  end if;

  -- Replay: a repeated request returns the orders the first attempt created.
  select r.order_ids into v_existing
  from public.order_checkout_requests r
  where r.buyer_id = v_uid and r.key = p_idempotency_key;
  if found then
    return jsonb_build_object('orders', v_existing, 'duplicate', true, 'skipped', 0);
  end if;

  -- Validate and price every line from canonical data. Lines that are no
  -- longer orderable (hidden/unapproved product, deleted variant, missing
  -- price) are skipped, exactly like the cart summary, and reported back.
  for rec in
    select
      ci.product_id,
      ci.variant_id,
      ci.quantity,
      p.title,
      p.unit,
      p.supplier_id,
      coalesce(p.gst_rate, 0) as gst_rate,
      coalesce(v.moq, p.moq) as effective_moq,
      v.label as variant_label,
      case
        when ci.variant_id is not null then
          (select (cv->>'customer_price')::numeric
             from jsonb_array_elements(sp.customer_variant_prices) cv
            where cv->>'id' = ci.variant_id::text)
        else
          least(
            sp.customer_price,
            coalesce(
              (select min((s2.slab->>'price')::numeric)
                 from jsonb_array_elements(sp.customer_price_slabs) s2(slab)
                where (s2.slab->>'min_qty')::integer <= ci.quantity),
              sp.customer_price
            )
          )
      end as unit_price
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    left join public.product_variants v
      on v.id = ci.variant_id and v.product_id = ci.product_id
    left join public.storefront_prices sp on sp.product_id = ci.product_id
    where ci.buyer_id = v_uid
      -- Only this shop's cart; each shop has its own cart and orders.
      and coalesce(p.store_id, (select id from public.stores where slug = 'd2h-core')) = v_store.id
  loop
    if rec.unit_price is null
       or (rec.variant_id is not null and rec.variant_label is null) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    if rec.quantity < 1 then
      raise exception 'Invalid quantity in your cart';
    end if;
    if rec.quantity < rec.effective_moq then
      raise exception 'Minimum order quantity not met for %', rec.title;
    end if;

    v_line_total := round(rec.unit_price * rec.quantity, 2);
    v_products := array_append(v_products, rec.product_id);
    v_variants := array_append(v_variants, rec.variant_id);
    v_quantities := array_append(v_quantities, rec.quantity);
    v_prices := array_append(v_prices, rec.unit_price);
    v_titles := array_append(v_titles, rec.title);
    v_units := array_append(v_units, rec.unit);
    v_variant_labels := array_append(v_variant_labels, rec.variant_label);
    v_suppliers := array_append(v_suppliers, rec.supplier_id);
    v_gst_rates := array_append(v_gst_rates, rec.gst_rate);
    v_cart_total := v_cart_total + v_line_total;
  end loop;

  if array_length(v_products, 1) is null then
    raise exception 'Your cart has no orderable items';
  end if;
  -- The shop's minimum (stores.min_order_value, shown by the cart too).
  if v_cart_total < v_store.min_order_value then
    raise exception 'The minimum order value is Rs %', to_char(v_store.min_order_value, 'FM99,99,99,990');
  end if;

  -- Optional Direct2Hub wallet credit. Serialise per user so two checkouts
  -- can never spend the same balance.
  if p_use_wallet then
    perform pg_advisory_xact_lock(hashtext('wallet:' || v_uid::text));
    v_wallet_left := greatest(internal.wallet_balance(v_uid), 0);
  end if;

  -- One order per supplier, all inside this single transaction.
  for s in
    select distinct sup from unnest(v_suppliers) sup order by sup
  loop
    v_group_subtotal := 0;
    v_group_gst_gross := 0;
    v_group_items := 0;
    for i in 1 .. array_length(v_products, 1) loop
      if v_suppliers[i] = s then
        v_group_subtotal := v_group_subtotal + round(v_prices[i] * v_quantities[i], 2);
        v_group_gst_gross := v_group_gst_gross
          + round(v_prices[i] * v_quantities[i], 2) * v_gst_rates[i] / 100;
        v_group_items := v_group_items + v_quantities[i];
      end if;
    end loop;

    -- Coupon for this supplier, revalidated server-side at checkout time.
    v_coupon_id := null;
    v_discount := 0;
    select c.* into v_coupon
    from public.cart_coupons cc
    join public.coupons c on c.supplier_id = cc.supplier_id and c.code = cc.code
    where cc.buyer_id = v_uid and cc.supplier_id = s;
    if found
       and v_coupon.is_active
       and (v_coupon.expires_at is null or v_coupon.expires_at > now())
       and (v_coupon.usage_limit is null or v_coupon.used_count < v_coupon.usage_limit)
       and v_group_subtotal >= v_coupon.min_order_value then
      if v_coupon.type = 'percent' then
        v_discount := round(v_group_subtotal * v_coupon.percent_value / 100);
        if v_coupon.max_discount is not null then
          v_discount := least(v_discount, v_coupon.max_discount);
        end if;
      elsif v_coupon.type = 'flat' then
        v_discount := least(greatest(coalesce(v_coupon.flat_value, 0), 0), v_group_subtotal);
      end if;
      -- Other coupon types (freebie / free shipping / buy-x-get-y / loyalty)
      -- fulfil at checkout in a later phase and carry no priced discount.
      v_discount := greatest(v_discount, 0);
      v_coupon_id := v_coupon.id;
    end if;

    -- GST is due on what is paid: scale by (subtotal - discount) / subtotal.
    -- Same rule as gstForLines(lines, total / subtotal) in lib/buyer/cart.ts.
    v_group_gst := case
      when v_group_subtotal > 0
        then round(v_group_gst_gross * (v_group_subtotal - v_discount) / v_group_subtotal, 2)
      else 0
    end;

    v_wallet_use := least(v_wallet_left, v_group_subtotal - v_discount + v_group_gst);
    v_wallet_left := v_wallet_left - v_wallet_use;

    insert into public.orders (
      supplier_id, buyer_id, status, subtotal, discount, coupon_id, gst_amount,
      wallet_amount, item_count, delivery, buyer_note, region, store_id
    )
    values (
      s, v_uid, 'new', v_group_subtotal - v_discount, v_discount, v_coupon_id, v_group_gst,
      v_wallet_use, v_group_items, p_delivery,
      nullif(trim(coalesce(p_buyer_note, '')), ''),
      p_delivery->>'state', v_store.id
    )
    returning id, reference into v_order_id, v_reference;

    if v_wallet_use > 0 then
      insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
      values (v_uid, 'debit', v_wallet_use, 'order_payment', 'Used on order ' || v_reference, v_reference);
    end if;

    for i in 1 .. array_length(v_products, 1) loop
      if v_suppliers[i] = s then
        insert into public.order_items (
          order_id, product_id, variant_id, quantity, unit_price,
          title, variant_label, unit, gst_rate
        )
        values (
          v_order_id, v_products[i], v_variants[i], v_quantities[i], v_prices[i],
          v_titles[i], v_variant_labels[i], v_units[i], v_gst_rates[i]
        );
      end if;
    end loop;

    if v_coupon_id is not null and v_discount > 0 then
      update public.coupons
      set used_count = used_count + 1
      where id = v_coupon_id;
    end if;

    insert into public.order_events (order_id, event, actor_id, data)
    values (
      v_order_id,
      'order_created',
      v_uid,
      jsonb_build_object(
        'subtotal', v_group_subtotal - v_discount,
        'discount', v_discount,
        'gst_amount', v_group_gst,
        'wallet_amount', v_wallet_use,
        'item_count', v_group_items
      )
    );

    -- Clear exactly the ordered lines for this supplier (unavailable lines
    -- stay in the cart so the buyer can see what did not go through).
    for i in 1 .. array_length(v_products, 1) loop
      if v_suppliers[i] = s then
        delete from public.cart_items
        where buyer_id = v_uid
          and product_id = v_products[i]
          and variant_id is not distinct from v_variants[i];
      end if;
    end loop;
    delete from public.cart_coupons where buyer_id = v_uid and supplier_id = s;

    v_orders := v_orders || jsonb_build_array(jsonb_build_object(
      'order_id', v_order_id,
      'supplier_id', s,
      'subtotal', v_group_subtotal - v_discount,
      'gst_amount', v_group_gst,
      'item_count', v_group_items
    ));
  end loop;

  insert into public.order_checkout_requests (buyer_id, key, order_ids)
  values (v_uid, p_idempotency_key, v_orders);

  return jsonb_build_object('orders', v_orders, 'duplicate', false, 'skipped', v_skipped);
end;
$$;

revoke all on function public.create_orders_from_cart(jsonb, text, uuid, boolean, uuid) from public, anon;
grant execute on function public.create_orders_from_cart(jsonb, text, uuid, boolean, uuid) to authenticated;

create or replace function public.edit_order_items(
  p_order_id uuid, p_lines jsonb, p_save boolean default false, p_refund text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders%rowtype;
  v_line jsonb;
  v_product uuid;
  v_variant uuid;
  v_qty integer;
  v_old public.order_items%rowtype;
  v_title text;
  v_price numeric;
  v_rate numeric;
  v_gross numeric(12, 2) := 0;
  v_gst_gross numeric := 0;
  v_items integer := 0;
  v_discount numeric(12, 2);
  v_gst numeric(12, 2);
  v_total numeric(12, 2);
  v_wallet numeric(12, 2);
  v_refund numeric(12, 2);
  v_changed boolean := false;
  v_keep uuid[] := '{}';
  v_new jsonb := '[]'::jsonb;
  v_seen text[] := '{}';
  v_due numeric(12, 2);
  v_paid numeric(12, 2);
  v_balance numeric(12, 2);
  v_pay_status text;
  v_new_paid numeric(12, 2);
  v_cash_refund numeric(12, 2) := 0;
  v_before jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in again to continue' using errcode = '28000';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not internal.is_company_member(v_order.supplier_id) then
    raise exception 'Order not found';
  end if;
  if v_order.status not in ('new', 'confirmed') then
    raise exception 'Products can only be changed before processing starts';
  end if;
  if v_order.payment_status = 'claimed' then
    raise exception 'The customer says they paid: confirm or reject that payment first, then change the products';
  end if;
  if p_refund is not null and p_refund not in ('wallet', 'manual') then
    raise exception 'Invalid refund choice';
  end if;
  if exists (select 1 from public.quotations q where q.order_id = p_order_id and q.status = 'accepted') then
    raise exception 'This order has an agreed quotation, so its products can''t be changed';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Keep at least one product. To stop the whole order, cancel it instead';
  end if;
  if jsonb_array_length(p_lines) > 200 then
    raise exception 'Too many products in one order';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    begin
      v_product := (v_line->>'product_id')::uuid;
      v_variant := nullif(v_line->>'variant_id', '')::uuid;
      v_qty := (v_line->>'quantity')::integer;
    exception when others then
      raise exception 'Invalid product line';
    end;
    if v_product is null or v_qty is null or v_qty < 1 or v_qty > 100000 then
      raise exception 'Quantity must be between 1 and 100000';
    end if;
    if (v_product::text || ':' || coalesce(v_variant::text, '')) = any (v_seen) then
      raise exception 'The same product is listed twice';
    end if;
    v_seen := v_seen || (v_product::text || ':' || coalesce(v_variant::text, ''));

    select * into v_old from public.order_items i
     where i.order_id = p_order_id and i.product_id = v_product and i.variant_id is not distinct from v_variant
     order by i.created_at limit 1;
    if found and v_old.quantity = v_qty then
      -- Untouched: keeps the price it was ordered at.
      v_price := v_old.unit_price;
      v_rate := coalesce(v_old.gst_rate, 0);
      v_title := v_old.title;
      v_keep := v_keep || v_old.id;
    else
      v_changed := true;
      -- Store price for this quantity, only for this seller's products on sale.
      select p.title,
             coalesce(p.gst_rate, 0),
             case when v_variant is not null then
                    (select (cv->>'customer_price')::numeric from jsonb_array_elements(sp.customer_variant_prices) cv
                      where cv->>'id' = v_variant::text)
                  else least(sp.customer_price, coalesce(
                    (select min((s.slab->>'price')::numeric) from jsonb_array_elements(sp.customer_price_slabs) s(slab)
                      where (s.slab->>'min_qty')::integer <= v_qty), sp.customer_price))
             end
        into v_title, v_rate, v_price
        from public.products p
        join public.storefront_prices sp on sp.product_id = p.id
       where p.id = v_product and p.supplier_id = v_order.supplier_id
         and p.store_id is not distinct from v_order.store_id;
      if v_price is null then
        raise exception 'A product you chose is not for sale right now';
      end if;
      if v_variant is not null and not exists (
        select 1 from public.product_variants v where v.id = v_variant and v.product_id = v_product) then
        raise exception 'A product you chose is not for sale right now';
      end if;
    end if;

    v_gross := v_gross + round(v_price * v_qty, 2);
    v_gst_gross := v_gst_gross + round(v_price * v_qty, 2) * v_rate / 100;
    v_items := v_items + v_qty;
    v_new := v_new || jsonb_build_object('product_id', v_product, 'variant_id', v_variant, 'quantity', v_qty,
                                         'unit_price', v_price, 'gst_rate', v_rate, 'title', v_title,
                                         'old_id', case when found then v_old.id end);
  end loop;

  -- Something removed?
  if exists (select 1 from public.order_items i where i.order_id = p_order_id and not (i.id = any (v_keep))
               and not exists (select 1 from jsonb_array_elements(v_new) n where (n->>'old_id')::uuid = i.id)) then
    v_changed := true;
  end if;

  -- Same coupon money off as before, never more than the items; GST on what is paid.
  v_discount := least(v_order.discount, v_gross);
  v_gst := case when v_gross > 0 then round(v_gst_gross * (v_gross - v_discount) / v_gross, 2) else 0 end;
  v_total := v_gross - v_discount + v_gst;
  v_wallet := least(v_order.wallet_amount, v_total);
  v_refund := v_order.wallet_amount - v_wallet;

  -- Money already received for this order (wallet not counted).
  v_due := v_total - v_wallet;
  v_paid := case when v_order.payment_status = 'paid'
                 then coalesce(v_order.paid_amount, internal.order_due(v_order))
                 else coalesce(v_order.paid_amount, 0) end;
  v_balance := v_due - v_paid;
  v_pay_status := v_order.payment_status;
  v_new_paid := v_order.paid_amount;
  if v_order.payment_status = 'paid' or v_paid > 0 then
    if v_balance > 0 then
      -- More to pay: only the extra is awaited.
      v_new_paid := v_paid;
      if v_order.payment_status = 'paid' then v_pay_status := 'pending'; end if;
    else
      v_pay_status := 'paid';
      v_new_paid := v_due;
      v_cash_refund := -v_balance;
    end if;
  end if;

  if p_save and not v_changed then
    raise exception 'Nothing was changed';
  end if;
  if p_save and v_cash_refund > 0 and p_refund is null then
    raise exception 'Choose how the customer gets the extra money back';
  end if;
  if p_save then
    perform pg_advisory_xact_lock(hashtext('wallet:' || v_order.buyer_id::text));
    v_before := internal.order_snapshot(p_order_id);
    delete from public.order_items i where i.order_id = p_order_id and not (i.id = any (v_keep));
    insert into public.order_items (order_id, product_id, variant_id, quantity, unit_price, title, gst_rate)
    select p_order_id, (n->>'product_id')::uuid, nullif(n->>'variant_id', '')::uuid, (n->>'quantity')::integer,
           (n->>'unit_price')::numeric, n->>'title', (n->>'gst_rate')::numeric
      from jsonb_array_elements(v_new) n
     where (n->>'old_id') is null or not ((n->>'old_id')::uuid = any (v_keep));

    perform set_config('app.order_items_edit', 'on', true);
    update public.orders
       set subtotal = v_gross - v_discount, discount = v_discount, gst_amount = v_gst,
           item_count = v_items, wallet_amount = v_wallet,
           payment_status = v_pay_status, paid_amount = v_new_paid,
           refund_due = refund_due + case when p_refund = 'manual' then v_cash_refund else 0 end
     where id = p_order_id;
    perform set_config('app.order_items_edit', 'off', true);

    if v_refund > 0 then
      insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
      values (v_order.buyer_id, 'credit', v_refund, 'refund',
              'Wallet refund: order ' || v_order.reference || ' was changed', v_order.reference);
    end if;
    if v_cash_refund > 0 and p_refund = 'wallet' then
      insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
      values (v_order.buyer_id, 'credit', v_cash_refund, 'refund',
              'Refund: order ' || v_order.reference || ' was changed after payment', v_order.reference);
    end if;
    -- before / after: Undo and Redo put the order back exactly as it was.
    -- clock_timestamp(): after the payment event this same change wrote.
    insert into public.order_events (order_id, event, actor_id, data, created_at)
    values (p_order_id, 'items_changed', v_uid, jsonb_build_object(
      'before', v_before,
      'after', internal.order_snapshot(p_order_id),
      'wallet_credit', v_refund + case when p_refund = 'wallet' then v_cash_refund else 0 end,
      'from', jsonb_build_object('subtotal', v_order.subtotal, 'gst', v_order.gst_amount, 'items', v_order.item_count,
                                 'wallet', v_order.wallet_amount),
      'to', jsonb_build_object('subtotal', v_gross - v_discount, 'gst', v_gst, 'items', v_items, 'wallet', v_wallet),
      'wallet_refund', v_refund, 'paid', v_paid, 'balance', v_balance,
      'cash_refund', v_cash_refund, 'refund_by', case when v_cash_refund > 0 then p_refund end), clock_timestamp());
    insert into public.notification_outbox (order_id, recipient_user_id, recipient_phone, template, payload)
    values (p_order_id, v_order.buyer_id, nullif(trim(coalesce(v_order.delivery->>'phone', '')), ''), 'order_updated_buyer',
            jsonb_build_object('reference', v_order.reference, 'total', v_total - v_wallet));
  end if;

  return jsonb_build_object(
    'subtotal', v_gross, 'discount', v_discount, 'gst', v_gst, 'total', v_total,
    'wallet', v_wallet, 'wallet_refund', v_refund, 'to_collect', v_total - v_wallet,
    'items', v_items, 'changed', v_changed,
    'paid', v_paid, 'balance', v_balance, 'cash_refund', v_cash_refund, 'payment_status', v_pay_status,
    'lines', (select coalesce(jsonb_agg(n - 'old_id'), '[]'::jsonb) from jsonb_array_elements(v_new) n));
end;
$$;

-- Direct2Hub's owner works in both shops' dashboards.
insert into public.account_stores (profile_id, store_id)
select c.owner_id, s.id from public.companies c, public.stores s
 where c.id = '0d7e57e1-afa2-46ea-937d-49b06edc360a' and s.slug = 'd2h-select'
on conflict do nothing;
