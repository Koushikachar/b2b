-- Products can change after payment too (owner request, 2026-12-04).
--
-- orders.paid_amount: money actually received (not counting the Direct2Hub
--   wallet), set when the supplier confirms payment.
-- orders.refund_due: money the supplier still has to send back by hand.
--
-- When a paid order's products change:
--   * higher total: payment goes back to "Awaiting payment" for the extra;
--   * lower total: the supplier chooses: back to the customer's wallet, or
--     "I'll send it myself" (shown as refund due until marked sent).
-- Still locked while the customer's payment claim waits to be checked.

alter table public.orders
  add column if not exists paid_amount numeric(12, 2),
  add column if not exists refund_due numeric(12, 2) not null default 0;
alter table public.orders drop constraint if exists orders_paid_amount_check;
alter table public.orders add constraint orders_paid_amount_check check (paid_amount is null or paid_amount >= 0);
alter table public.orders drop constraint if exists orders_refund_due_check;
alter table public.orders add constraint orders_refund_due_check check (refund_due >= 0);

-- What the customer has to pay for an order: the agreed quotation, else items
-- plus GST; minus what the wallet paid.
create or replace function internal.order_due(o public.orders)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(coalesce(
    (select q.total from public.quotations q
      where q.order_id = o.id and q.status = 'accepted' order by q.version desc limit 1),
    o.subtotal + o.gst_amount) - o.wallet_amount, 0);
$$;
revoke all on function internal.order_due(public.orders) from public, anon, authenticated;

-- Orders already marked paid: they were paid in full.
update public.orders o set paid_amount = internal.order_due(o)
 where o.payment_status = 'paid' and o.paid_amount is null;

-- Nobody sets these two by hand: confirming payment records the amount, and
-- only edit_order_items / mark_refund_sent change them otherwise.
create or replace function internal.guard_paid_amount()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('app.order_items_edit', true) = 'on' then
    return new;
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
drop trigger if exists guard_paid_amount on public.orders;
create trigger guard_paid_amount before update on public.orders
  for each row execute function internal.guard_paid_amount();

-- The supplier sent the refund due (UPI / bank).
create or replace function public.mark_refund_sent(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in again to continue' using errcode = '28000';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not internal.is_company_member(v_order.supplier_id) then
    raise exception 'Order not found';
  end if;
  if v_order.refund_due <= 0 then
    raise exception 'No refund is due on this order';
  end if;
  perform set_config('app.order_items_edit', 'on', true);
  update public.orders set refund_due = 0 where id = p_order_id;
  perform set_config('app.order_items_edit', 'off', true);
  insert into public.order_events (order_id, event, actor_id, data)
  values (p_order_id, 'refund_sent', (select auth.uid()), jsonb_build_object('amount', v_order.refund_due));
end;
$$;
revoke all on function public.mark_refund_sent(uuid) from public, anon;
grant execute on function public.mark_refund_sent(uuid) to authenticated;

-- edit_order_items gains the refund choice and payment rules.
drop function if exists public.edit_order_items(uuid, jsonb, boolean);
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
  if v_order.status not in ('new', 'confirmed', 'processing') then
    raise exception 'Products can only be changed before the order ships';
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

-- Payment changes made by a product change are marked, and Undo skips them.
CREATE OR REPLACE FUNCTION internal.audit_order_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if new.status is distinct from old.status then
    insert into public.order_events (order_id, event, actor_id, data)
    values (
      new.id,
      'status_changed',
      v_uid,
      jsonb_build_object('from', old.status, 'to', new.status)
    );
  end if;

  if new.payment_status is distinct from old.payment_status then
    insert into public.order_events (order_id, event, actor_id, data)
    values (
      new.id,
      'payment_status_changed',
      v_uid,
      jsonb_build_object(
        'from', old.payment_status,
        'to', new.payment_status,
        'confirmed_by', new.payment_confirmed_by,
        'reference', new.payment_claim_reference,
        -- Set when a product change moved the payment (Undo must not reverse it).
        'by', case when current_setting('app.order_items_edit', true) = 'on' then 'items_change' end
      )
    );
  end if;

  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    insert into public.order_events (order_id, event, actor_id, data)
    values (
      new.id,
      'order_cancelled',
      v_uid,
      jsonb_build_object('reason', new.rejection_reason)
    );
  end if;

  return new;
end;
$$;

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
    and event in ('status_changed', 'payment_status_changed', 'step_undone', 'step_redone')
  order by created_at desc, id desc
  limit 1;
  if not found then
    raise exception 'Nothing to %', p_action;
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
