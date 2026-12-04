-- The supplier changes an order's products: add, remove, more or fewer
-- (owner request, 2026-12-04). Only the selling company's owner or order team,
-- only before the order ships, and only while no payment is recorded.
-- Prices are always the store price (with quantity price breaks); lines that
-- did not change keep the price the customer ordered at. GST is worked out
-- again the same way as at checkout. If the new total is below what was paid
-- from the Direct2Hub wallet, the difference goes back to the wallet.

-- Team members could write order_items directly (any price) through the Data
-- API. Nothing in the app does that, so only reading stays; changes go through
-- edit_order_items below.
drop policy if exists order_items_staff_all on public.order_items;

alter table public.notification_outbox drop constraint if exists notification_outbox_template_check;
alter table public.notification_outbox add constraint notification_outbox_template_check check (template = any (array[
  'new_order_supplier', 'quotation_sent_buyer', 'quotation_accepted_supplier', 'quotation_rejected_supplier',
  'order_confirmed_buyer', 'order_rejected_buyer', 'order_shipped_buyer', 'order_delivered_buyer',
  'payment_confirmed_buyer', 'payment_claimed_supplier', 'payment_not_received_buyer', 'order_updated_buyer']));

-- p_lines: [{"product_id": uuid, "variant_id": uuid|null, "quantity": int}, ...]
-- p_save false = only work out the new amounts (preview), nothing is changed.
create or replace function public.edit_order_items(p_order_id uuid, p_lines jsonb, p_save boolean default false)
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
begin
  if v_uid is null then
    raise exception 'Sign in again to continue' using errcode = '28000';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not internal.is_company_member(v_order.supplier_id) then
    raise exception 'Order not found';
  end if;
  if v_order.status not in ('new', 'confirmed', 'processing') then
    raise exception 'Products can only be changed before the order ships';
  end if;
  if v_order.payment_status in ('claimed', 'paid') then
    raise exception 'A payment is already recorded for this order, so its products can''t be changed';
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
       where p.id = v_product and p.supplier_id = v_order.supplier_id;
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

  if p_save and not v_changed then
    raise exception 'Nothing was changed';
  end if;
  if p_save then
    perform pg_advisory_xact_lock(hashtext('wallet:' || v_order.buyer_id::text));
    delete from public.order_items i where i.order_id = p_order_id and not (i.id = any (v_keep));
    insert into public.order_items (order_id, product_id, variant_id, quantity, unit_price, title, gst_rate)
    select p_order_id, (n->>'product_id')::uuid, nullif(n->>'variant_id', '')::uuid, (n->>'quantity')::integer,
           (n->>'unit_price')::numeric, n->>'title', (n->>'gst_rate')::numeric
      from jsonb_array_elements(v_new) n
     where (n->>'old_id') is null or not ((n->>'old_id')::uuid = any (v_keep));

    perform set_config('app.order_items_edit', 'on', true);
    update public.orders
       set subtotal = v_gross - v_discount, discount = v_discount, gst_amount = v_gst,
           item_count = v_items, wallet_amount = v_wallet
     where id = p_order_id;
    perform set_config('app.order_items_edit', 'off', true);

    if v_refund > 0 then
      insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
      values (v_order.buyer_id, 'credit', v_refund, 'refund',
              'Wallet refund: order ' || v_order.reference || ' was changed', v_order.reference);
    end if;
    insert into public.order_events (order_id, event, actor_id, data)
    values (p_order_id, 'items_changed', v_uid, jsonb_build_object(
      'from', jsonb_build_object('subtotal', v_order.subtotal, 'gst', v_order.gst_amount, 'items', v_order.item_count,
                                 'wallet', v_order.wallet_amount),
      'to', jsonb_build_object('subtotal', v_gross - v_discount, 'gst', v_gst, 'items', v_items, 'wallet', v_wallet),
      'wallet_refund', v_refund));
    insert into public.notification_outbox (order_id, recipient_user_id, recipient_phone, template, payload)
    values (p_order_id, v_order.buyer_id, nullif(trim(coalesce(v_order.delivery->>'phone', '')), ''), 'order_updated_buyer',
            jsonb_build_object('reference', v_order.reference, 'total', v_total - v_wallet));
  end if;

  return jsonb_build_object(
    'subtotal', v_gross, 'discount', v_discount, 'gst', v_gst, 'total', v_total,
    'wallet', v_wallet, 'wallet_refund', v_refund, 'to_collect', v_total - v_wallet,
    'items', v_items, 'changed', v_changed,
    'lines', (select coalesce(jsonb_agg(n - 'old_id'), '[]'::jsonb) from jsonb_array_elements(v_new) n));
end;
$$;
revoke all on function public.edit_order_items(uuid, jsonb, boolean) from public, anon;
grant execute on function public.edit_order_items(uuid, jsonb, boolean) to authenticated;

-- The two order guards let that one update through (copied from the live
-- definitions, only the flag check is new).
CREATE OR REPLACE FUNCTION internal.guard_order_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_supplier_side boolean;
begin
  -- Undo/redo (public.order_step_history) already checked the caller and the
  -- step; the flag is transaction-local and set only inside that function.
  if current_setting('app.order_step_history', true) = 'on' then
    return new;
  end if;

  -- Product changes (public.edit_order_items) set this flag for its own
  -- update only; that function checked the caller and works out every amount.
  if current_setting('app.order_items_edit', true) = 'on' then
    return new;
  end if;

  -- Service role (seed/scripts) and admins bypass the guard.
  if v_uid is null or internal.is_admin() then
    return new;
  end if;

  -- Payment claim (claim_order_payment): order status unchanged, payment
  -- moves to 'claimed' with a reference, and nothing the supplier owns is
  -- touched. Checked before the supplier branch so a buyer who also belongs to
  -- the selling company can still claim. A buyer can never reach 'paid'.
  if new.buyer_id = v_uid
     and new.status is not distinct from old.status
     and old.payment_status in ('not_requested', 'pending')
     and new.payment_status = 'claimed'
     and new.payment_claim_reference is not null
     and new.payment_confirmed_by is not distinct from old.payment_confirmed_by
     and new.payment_confirmed_at is not distinct from old.payment_confirmed_at
     and new.subtotal is not distinct from old.subtotal
     and new.discount is not distinct from old.discount
     and new.item_count is not distinct from old.item_count
     and new.delivery is not distinct from old.delivery
     and new.buyer_note is not distinct from old.buyer_note
     and new.supplier_note is not distinct from old.supplier_note
     and new.reference is not distinct from old.reference
     and new.supplier_id is not distinct from old.supplier_id
     and new.created_at is not distinct from old.created_at
     and new.region is not distinct from old.region then
    return new;
  end if;

  v_supplier_side := internal.is_company_member(new.supplier_id);
  if not v_supplier_side then
    -- The only other buyer-side order write is the quote-rejection path
    -- performed by respond_to_quotation: status quoted -> new, nothing else
    -- touched, and only on their own order.
    if new.buyer_id = v_uid
       and old.status = 'quoted' and new.status = 'new'
       and new.payment_status is not distinct from old.payment_status
       and new.subtotal is not distinct from old.subtotal
       and new.delivery is not distinct from old.delivery
       and new.buyer_note is not distinct from old.buyer_note
       and new.supplier_note is not distinct from old.supplier_note then
      return new;
    end if;
    raise exception 'Only the supplier can update an order directly';
  end if;

  -- Immutable core: identity, ownership, money, delivery snapshot, buyer text.
  if new.id is distinct from old.id then
    raise exception 'id cannot be changed';
  end if;
  if new.supplier_id is distinct from old.supplier_id then
    raise exception 'supplier_id cannot be changed';
  end if;
  if new.buyer_id is distinct from old.buyer_id then
    raise exception 'buyer_id cannot be changed';
  end if;
  if new.reference is distinct from old.reference then
    raise exception 'reference cannot be changed';
  end if;
  if new.subtotal is distinct from old.subtotal then
    raise exception 'subtotal cannot be changed (revise via a quotation)';
  end if;
  if new.item_count is distinct from old.item_count then
    raise exception 'item_count cannot be changed';
  end if;
  if new.delivery is distinct from old.delivery then
    raise exception 'delivery snapshot cannot be changed';
  end if;
  if new.buyer_note is distinct from old.buyer_note then
    raise exception 'buyer_note cannot be changed';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'created_at cannot be changed';
  end if;
  if new.region is distinct from old.region then
    raise exception 'region cannot be changed';
  end if;

  -- Order status lifecycle.
  if new.status is distinct from old.status then
    if not exists (
      select 1 from (values
        ('new', 'quoted'),
        ('new', 'confirmed'),
        ('new', 'cancelled'),
        ('quoted', 'new'),
        ('quoted', 'confirmed'),
        ('quoted', 'cancelled'),
        ('confirmed', 'processing'),
        ('confirmed', 'cancelled'),
        ('processing', 'shipped'),
        ('processing', 'cancelled'),
        ('shipped', 'delivered')
      ) as t(from_status, to_status)
      where t.from_status = old.status and t.to_status = new.status
    ) then
      raise exception 'Order status cannot move from % to %', old.status, new.status;
    end if;

    -- Stage timestamps are recorded here so every writer gets them right.
    if new.status = 'shipped' and new.shipped_at is null then
      new.shipped_at := now();
    end if;
    if new.status = 'delivered' and new.delivered_at is null then
      new.delivered_at := now();
    end if;
    if new.status = 'cancelled' and new.cancelled_at is null then
      new.cancelled_at := now();
    end if;
  end if;

  -- Payment status is separate from order status and supplier-controlled.
  -- `claimed` is reached by the buyer RPC above; from there the supplier either
  -- confirms receipt ('paid') or reports the money did not arrive ('pending').
  if new.payment_status is distinct from old.payment_status then
    if not exists (
      select 1 from (values
        ('not_requested', 'pending'),
        ('not_requested', 'paid'),
        ('pending', 'paid'),
        ('claimed', 'paid'),
        ('claimed', 'pending')
      ) as t(from_status, to_status)
      where t.from_status = old.payment_status and t.to_status = new.payment_status
    ) then
      raise exception 'Payment status cannot move from % to %', old.payment_status, new.payment_status;
    end if;

    if new.payment_status = 'paid' then
      -- Record who confirmed receipt and when. Never derived from a buyer
      -- action; only a supplier-side actor reaches this branch. The buyer's
      -- claim reference is kept as history.
      new.payment_confirmed_by := v_uid;
      new.payment_confirmed_at := now();
    elsif new.payment_status = 'claimed' then
      new.payment_confirmed_by := null;
      new.payment_confirmed_at := null;
      if new.payment_claimed_at is null then
        new.payment_claimed_at := now();
      end if;
    else
      new.payment_confirmed_by := null;
      new.payment_confirmed_at := null;
      -- Back to 'pending' means the supplier did not receive the claim's
      -- money; clear the stale claim so the buyer can submit again.
      if new.payment_status = 'pending' then
        new.payment_claim_reference := null;
        new.payment_claimed_at := null;
      end if;
    end if;
  end if;

  return new;
end;
$$;

CREATE OR REPLACE FUNCTION internal.guard_order_gst()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $$
begin
  -- Product changes (public.edit_order_items) set this flag for its own
  -- update only; that function checked the caller and works out every amount.
  if current_setting('app.order_items_edit', true) = 'on' then
    return new;
  end if;
  if (new.gst_amount is distinct from old.gst_amount
      or new.wallet_amount is distinct from old.wallet_amount)
     and (select auth.uid()) is not null
     and not internal.is_admin() then
    raise exception 'gst_amount and wallet_amount cannot be changed';
  end if;
  return new;
end;
$$;
