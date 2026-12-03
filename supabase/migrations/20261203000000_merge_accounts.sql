-- Merge two accounts of one person (owner request, 2026-12-03): one made with
-- an email / Google, one made with a mobile number. The OLDER account stays;
-- the newer one's orders, wallet, addresses and lists move into it, and either
-- login then opens it. Only one welcome bonus is kept. All or nothing.
--
-- Service role only. The server action (lib/auth/merge-actions.ts) proves the
-- caller owns both: a live session for one, a fresh code for the other.
-- The emptied account is kept (not deleted), without a login, and banned.
create or replace function public.merge_accounts(p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keep auth.users%rowtype;
  v_gone auth.users%rowtype;
  v_balance numeric;
begin
  if p_a is null or p_b is null or p_a = p_b then
    raise exception 'merge_not_allowed';
  end if;
  -- Same lock as checkout (create_orders_from_cart), in a fixed order.
  perform pg_advisory_xact_lock(hashtext('wallet:' || least(p_a, p_b)::text));
  perform pg_advisory_xact_lock(hashtext('wallet:' || greatest(p_a, p_b)::text));
  perform 1 from auth.users where id in (p_a, p_b) order by id for update;

  select * into v_keep from auth.users where id in (p_a, p_b) order by created_at, id limit 1;
  select * into v_gone from auth.users where id in (p_a, p_b) and id <> v_keep.id;

  if v_keep.id is null or v_gone.id is null
     -- One email and one number at most: nothing to choose between.
     or (nullif(v_keep.email, '') is not null and nullif(v_gone.email, '') is not null)
     or (nullif(v_keep.phone, '') is not null and v_keep.phone_confirmed_at is not null
         and nullif(v_gone.phone, '') is not null)
     or coalesce(v_keep.banned_until > now(), false) or coalesce(v_gone.banned_until > now(), false)
     -- Suppliers, staff and admins keep their own logins; two-step stays meaningful.
     or (select count(*) from public.profiles where id = v_gone.id and user_type = 'buyer') <> 1
     or (select count(*) from public.profiles where id = v_keep.id and user_type in ('buyer', 'supplier')) <> 1
     or exists (select 1 from public.companies where owner_id = v_gone.id)
     or exists (select 1 from public.company_members where user_id = v_gone.id)
     or exists (select 1 from auth.mfa_factors where user_id in (v_keep.id, v_gone.id) and status = 'verified')
  then
    raise exception 'merge_not_allowed';
  end if;

  -- Rows with no "one per customer" rule: move all.
  update public.orders set buyer_id = v_keep.id where buyer_id = v_gone.id;
  update public.order_events set actor_id = v_keep.id where actor_id = v_gone.id;
  update public.quotations set accepted_by = v_keep.id where accepted_by = v_gone.id;
  update public.store_customers set buyer_id = v_keep.id where buyer_id = v_gone.id;
  update public.storefront_events set buyer_id = v_keep.id where buyer_id = v_gone.id;
  update public.notification_outbox set recipient_user_id = v_keep.id where recipient_user_id = v_gone.id;

  -- One default address.
  if exists (select 1 from public.buyer_addresses where buyer_id = v_keep.id and is_default) then
    update public.buyer_addresses set is_default = false where buyer_id = v_gone.id and is_default;
  end if;
  update public.buyer_addresses set buyer_id = v_keep.id where buyer_id = v_gone.id;

  -- One row per item: move what the kept account doesn't already have.
  update public.cart_items g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.cart_items k where k.buyer_id = v_keep.id
       and k.product_id = g.product_id and k.variant_id is not distinct from g.variant_id);
  update public.cart_coupons g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.cart_coupons k where k.buyer_id = v_keep.id and k.supplier_id = g.supplier_id);
  update public.saved_products g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.saved_products k where k.buyer_id = v_keep.id and k.product_id = g.product_id);
  update public.recently_viewed g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.recently_viewed k where k.buyer_id = v_keep.id and k.product_id = g.product_id);
  update public.account_stores g set profile_id = v_keep.id
   where g.profile_id = v_gone.id and not exists (
     select 1 from public.account_stores k where k.profile_id = v_keep.id and k.store_id = g.store_id);
  update public.order_checkout_requests g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.order_checkout_requests k where k.buyer_id = v_keep.id and k.key = g.key);
  -- An event both accounts claimed stays (with its reward) on the closed one.
  update public.wallet_transactions w set user_id = v_keep.id
   where w.user_id = v_gone.id and w.reason <> 'signup_bonus' and not exists (
     select 1 from public.promo_event_claims g
       join public.promo_event_claims k on k.event_key = g.event_key and k.user_id = v_keep.id
      where g.user_id = v_gone.id and g.wallet_transaction_id = w.id);
  update public.promo_event_claims g set user_id = v_keep.id
   where g.user_id = v_gone.id and not exists (
     select 1 from public.promo_event_claims k where k.user_id = v_keep.id and k.event_key = g.event_key);

  -- One welcome bonus. If both were already spent the wallet would go below
  -- zero; it is brought back to 0 instead.
  update public.wallet_transactions set user_id = v_keep.id
   where user_id = v_gone.id and reason = 'signup_bonus' and not exists (
     select 1 from public.wallet_transactions where user_id = v_keep.id and reason = 'signup_bonus');
  v_balance := internal.wallet_balance(v_keep.id);
  if v_balance < 0 then
    insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
    values (v_keep.id, 'credit', -v_balance, 'adjustment', 'Wallet set to 0 after joining two accounts', 'merge');
  end if;

  -- Logins. Free them on the closed account first (both are unique).
  delete from auth.sessions where user_id = v_gone.id;
  delete from auth.one_time_tokens where user_id in (v_keep.id, v_gone.id);
  update auth.users
     set email = null, email_confirmed_at = null, phone = null, phone_confirmed_at = null,
         email_change = '', phone_change = '', encrypted_password = '', confirmation_token = '', recovery_token = '',
         email_change_token_new = '', email_change_token_current = '', phone_change_token = '',
         banned_until = '2999-12-31', updated_at = now()
   where id = v_gone.id;
  update public.profiles set email = null, phone = null where id = v_gone.id;

  if nullif(v_gone.email, '') is not null then
    update auth.users set email = v_gone.email, email_confirmed_at = v_gone.email_confirmed_at,
           email_change = '', email_change_token_new = '', email_change_token_current = ''
     where id = v_keep.id;
  end if;
  if nullif(v_gone.phone, '') is not null and v_gone.phone_confirmed_at is not null then
    -- on_auth_user_phone_confirmed copies it to the profile as verified.
    update auth.users set phone = v_gone.phone, phone_confirmed_at = v_gone.phone_confirmed_at,
           phone_change = '', phone_change_token = ''
     where id = v_keep.id;
  end if;

  -- Sign-in methods (Google, email, phone). Email and phone ones are named
  -- after their user, so they are renamed as they move.
  update auth.identities g
     set user_id = v_keep.id,
         provider_id = case when g.provider in ('email', 'phone') then v_keep.id::text else g.provider_id end,
         identity_data = case when g.provider in ('email', 'phone')
           then g.identity_data || jsonb_build_object('sub', v_keep.id::text) else g.identity_data end,
         updated_at = now()
   where g.user_id = v_gone.id and not exists (
     select 1 from auth.identities k where k.user_id = v_keep.id and k.provider = g.provider);
  update auth.users u
     set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('providers',
           (select coalesce(jsonb_agg(distinct i.provider), '[]'::jsonb) from auth.identities i where i.user_id = u.id)),
         updated_at = now()
   where u.id = v_keep.id;

  -- Fill only what the kept profile is missing.
  update public.profiles k
     set email = nullif((select u.email from auth.users u where u.id = k.id), ''),
         full_name = coalesce(nullif(k.full_name, ''), g.full_name),
         avatar_path = coalesce(k.avatar_path, g.avatar_path),
         business_type = coalesce(k.business_type, g.business_type),
         no_gstin = case when k.gstin is null and g.gstin is null then k.no_gstin or g.no_gstin else false end,
         gst_business_name = case when k.gstin is null then g.gst_business_name else k.gst_business_name end,
         gst_address = case when k.gstin is null then g.gst_address else k.gst_address end,
         gstin = coalesce(k.gstin, g.gstin),
         signup_bonus_celebrated_at = coalesce(k.signup_bonus_celebrated_at, g.signup_bonus_celebrated_at)
    from public.profiles g
   where k.id = v_keep.id and g.id = v_gone.id;

  insert into public.audit_logs (actor_id, entity_type, entity_id, action, meta)
  values (v_keep.id, 'profiles', v_keep.id, 'account_merged', jsonb_build_object('closed_account', v_gone.id));
  return v_keep.id;
end;
$$;

revoke all on function public.merge_accounts(uuid, uuid) from public, anon, authenticated;
grant execute on function public.merge_accounts(uuid, uuid) to service_role;
