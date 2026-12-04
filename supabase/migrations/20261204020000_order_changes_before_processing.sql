-- Products can be changed only until processing starts (owner request,
-- 2026-12-04). Same function otherwise.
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
    insert into public.order_events (order_id, event, actor_id, data)
    values (p_order_id, 'items_changed', v_uid, jsonb_build_object(
      'from', jsonb_build_object('subtotal', v_order.subtotal, 'gst', v_order.gst_amount, 'items', v_order.item_count,
                                 'wallet', v_order.wallet_amount),
      'to', jsonb_build_object('subtotal', v_gross - v_discount, 'gst', v_gst, 'items', v_items, 'wallet', v_wallet),
      'wallet_refund', v_refund, 'paid', v_paid, 'balance', v_balance,
      'cash_refund', v_cash_refund, 'refund_by', case when v_cash_refund > 0 then p_refund end));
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
revoke all on function public.edit_order_items(uuid, jsonb, boolean, text) from public, anon;
grant execute on function public.edit_order_items(uuid, jsonb, boolean, text) to authenticated;
