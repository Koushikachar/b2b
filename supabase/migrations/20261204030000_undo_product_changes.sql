-- Undo and Redo cover product changes too (owner request, 2026-12-04).
-- Each product change records the order before and after; Undo puts the
-- products, prices, GST and payment back exactly, and takes back any money the
-- change returned to the wallet (refused if the customer already spent it).
-- Redo applies the change again. Both refuse when the order changed since.

-- Products and money of an order, as Undo / Redo need them.
create or replace function internal.order_snapshot(p_order_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'subtotal', o.subtotal, 'discount', o.discount, 'gst_amount', o.gst_amount,
    'item_count', o.item_count, 'wallet_amount', o.wallet_amount, 'payment_status', o.payment_status,
    'paid_amount', o.paid_amount, 'refund_due', o.refund_due,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_id', i.product_id, 'variant_id', i.variant_id, 'quantity', i.quantity,
        'unit_price', i.unit_price, 'title', i.title, 'variant_label', i.variant_label,
        'unit', i.unit, 'gst_rate', i.gst_rate) order by i.created_at, i.id)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb))
  from public.orders o where o.id = p_order_id;
$$;
revoke all on function internal.order_snapshot(uuid) from public, anon, authenticated;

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
revoke all on function public.edit_order_items(uuid, jsonb, boolean, text) from public, anon;
grant execute on function public.edit_order_items(uuid, jsonb, boolean, text) to authenticated;

CREATE OR REPLACE FUNCTION public.order_step_history(p_order_id uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders%rowtype;
  v_last public.order_events%rowtype;
  v_field text;
  v_from text;   -- value the field has now
  v_to text;     -- value it will get
  v_current text;
  v_change public.order_events%rowtype;
  v_snap jsonb;
  v_expect jsonb;
  v_wallet numeric(12, 2);
begin
  if v_uid is null then
    raise exception 'You must be signed in' using errcode = '28000';
  end if;
  if p_action not in ('undo', 'redo') then
    raise exception 'Unknown action';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not internal.is_company_member(v_order.supplier_id) then
    raise exception 'Order not found';
  end if;

  select * into v_last
  from public.order_events
  where order_id = p_order_id
    and event in ('status_changed', 'payment_status_changed', 'step_undone', 'step_redone', 'items_changed')
    -- The payment move a product change made is part of that change.
    and not (event = 'payment_status_changed' and data->>'by' = 'items_change')
  order by created_at desc, id desc
  limit 1;
  if not found then
    raise exception 'Nothing to %', p_action;
  end if;

  -- A product change: put the order back to its snapshot (undo) or forward
  -- again (redo), with the same wallet money moving back or forward.
  if (p_action = 'undo' and (v_last.event = 'items_changed'
        or (v_last.event = 'step_redone' and v_last.data->>'field' = 'items')))
     or (p_action = 'redo' and v_last.event = 'step_undone' and v_last.data->>'field' = 'items') then
    select * into v_change from public.order_events
     where order_id = p_order_id
       and id = case when v_last.event = 'items_changed' then v_last.id else (v_last.data->>'change_id')::uuid end;
    if not found or v_change.data->'before' is null then
      raise exception 'This product change can''t be undone';
    end if;
    if v_order.status not in ('new', 'confirmed') then
      raise exception 'Products can only be changed before processing starts';
    end if;
    if v_order.payment_status = 'claimed' then
      raise exception 'The customer says they paid: confirm or reject that payment first';
    end if;
    v_snap := v_change.data->(case p_action when 'undo' then 'before' else 'after' end);
    v_expect := v_change.data->(case p_action when 'undo' then 'after' else 'before' end);
    -- Only straight back: anything changed since (a payment confirmed, a
    -- refund marked sent) and the snapshot no longer fits.
    if internal.order_snapshot(p_order_id) - 'items' is distinct from v_expect - 'items' then
      raise exception 'This order changed since; refresh and try again';
    end if;

    v_wallet := coalesce((v_change.data->>'wallet_credit')::numeric, 0);
    if v_wallet > 0 then
      perform pg_advisory_xact_lock(hashtext('wallet:' || v_order.buyer_id::text));
      if p_action = 'undo' then
        if internal.wallet_balance(v_order.buyer_id) < v_wallet then
          raise exception 'The customer has already spent the money that went back to their wallet, so this can''t be undone';
        end if;
        insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
        values (v_order.buyer_id, 'debit', v_wallet, 'adjustment',
                'Order ' || v_order.reference || ': product change undone', v_order.reference);
      else
        insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
        values (v_order.buyer_id, 'credit', v_wallet, 'refund',
                'Wallet refund: order ' || v_order.reference || ' was changed', v_order.reference);
      end if;
    end if;

    delete from public.order_items where order_id = p_order_id;
    insert into public.order_items (order_id, product_id, variant_id, quantity, unit_price, title, variant_label, unit, gst_rate)
    select p_order_id, (i->>'product_id')::uuid, nullif(i->>'variant_id', '')::uuid, (i->>'quantity')::integer,
           (i->>'unit_price')::numeric, i->>'title', i->>'variant_label', i->>'unit', (i->>'gst_rate')::numeric
      from jsonb_array_elements(v_snap->'items') i;
    perform set_config('app.order_items_edit', 'on', true);
    update public.orders
       set subtotal = (v_snap->>'subtotal')::numeric, discount = (v_snap->>'discount')::numeric,
           gst_amount = (v_snap->>'gst_amount')::numeric, item_count = (v_snap->>'item_count')::integer,
           wallet_amount = (v_snap->>'wallet_amount')::numeric, payment_status = v_snap->>'payment_status',
           paid_amount = (v_snap->>'paid_amount')::numeric, refund_due = (v_snap->>'refund_due')::numeric
     where id = p_order_id;
    perform set_config('app.order_items_edit', 'off', true);

    insert into public.order_events (order_id, event, actor_id, data, created_at)
    values (p_order_id, case p_action when 'undo' then 'step_undone' else 'step_redone' end, v_uid,
            jsonb_build_object('field', 'items', 'change_id', v_change.id), clock_timestamp());
    insert into public.notification_outbox (order_id, recipient_user_id, recipient_phone, template, payload)
    values (p_order_id, v_order.buyer_id, nullif(trim(coalesce(v_order.delivery->>'phone', '')), ''), 'order_updated_buyer',
            jsonb_build_object('reference', v_order.reference));
    return jsonb_build_object('field', 'items');
  end if;

  if p_action = 'redo' then
    if v_last.event <> 'step_undone' then
      raise exception 'Nothing to redo';
    end if;
    v_field := v_last.data->>'field';
    v_from := v_last.data->>'to';
    v_to := v_last.data->>'from';
  else
    if v_last.event = 'step_undone' then
      raise exception 'Nothing to undo';
    end if;
    v_field := case v_last.event
      when 'payment_status_changed' then 'payment_status'
      when 'status_changed' then 'status'
      else v_last.data->>'field'
    end;
    v_from := v_last.data->>'to';
    v_to := v_last.data->>'from';
    -- Customer-only changes (payment claim, quotation rejection) are decided by
    -- the kind of change, not by who made it: a supplier testing with their own
    -- buyer account must still be able to undo their supplier actions.
    if (v_field = 'payment_status' and v_from = 'claimed')
       or (v_field = 'status' and v_to = 'quoted' and v_from = 'new') then
      raise exception 'That change was made by the customer and can''t be undone';
    end if;
  end if;

  v_current := case v_field when 'status' then v_order.status else v_order.payment_status end;
  if v_field not in ('status', 'payment_status') or v_current is distinct from v_from or v_to is null then
    raise exception 'This order changed since; refresh and try again';
  end if;
  if v_last.data->>'by' = 'items_change' then
    raise exception 'That payment change came from changing the products; change the products again instead';
  end if;
  if v_field = 'status' and v_from = 'cancelled' and v_order.wallet_amount > 0 then
    raise exception 'This cancellation refunded wallet credit, so it can''t be undone';
  end if;

  perform set_config('app.order_step_history', 'on', true);
  if v_field = 'status' then
    update public.orders
    set status = v_to,
        -- Leaving a stage clears its timestamp; reaching one sets it.
        shipped_at = case when v_to = 'shipped' then coalesce(shipped_at, now())
                          when v_to in ('new', 'quoted', 'confirmed', 'processing') then null
                          else shipped_at end,
        delivered_at = case when v_to = 'delivered' then coalesce(delivered_at, now())
                            when v_to <> 'delivered' then null end,
        cancelled_at = case when v_to = 'cancelled' then coalesce(cancelled_at, now()) else null end,
        rejection_reason = case when v_to = 'cancelled'
                                then coalesce(rejection_reason, v_last.data->>'reason')
                                else null end
    where id = p_order_id;
  else
    update public.orders
    set payment_status = v_to,
        payment_confirmed_by = case when v_to = 'paid' then v_uid else null end,
        payment_confirmed_at = case when v_to = 'paid' then now() else null end
    where id = p_order_id;
  end if;
  perform set_config('app.order_step_history', 'off', true);

  -- clock_timestamp() sorts after the audit row written in this transaction.
  insert into public.order_events (order_id, event, actor_id, data, created_at)
  values (
    p_order_id,
    case p_action when 'undo' then 'step_undone' else 'step_redone' end,
    v_uid,
    jsonb_build_object('field', v_field, 'from', v_from, 'to', v_to, 'reason', v_order.rejection_reason),
    clock_timestamp()
  );

  return jsonb_build_object('field', v_field, 'from', v_from, 'to', v_to);
end;
$$;

