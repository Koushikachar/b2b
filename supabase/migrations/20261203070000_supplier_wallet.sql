-- Direct2Hub's owner can add to or remove from a buyer's wallet, always with a
-- reason the buyer also sees (owner request, 2026-12-03). Only the OWNER of
-- Direct2Hub's own company has this (internal.is_platform_owner).
alter table public.wallet_transactions drop constraint if exists wallet_transactions_reason_check;
alter table public.wallet_transactions
  add constraint wallet_transactions_reason_check
  check (reason in ('event_reward', 'refund', 'order_payment', 'adjustment', 'signup_bonus', 'supplier_adjustment'));

-- The same click sent twice (double tap, retry) changes the wallet once.
alter table public.wallet_transactions add column if not exists request_id uuid;
create unique index if not exists wallet_transactions_request_id
  on public.wallet_transactions (request_id) where request_id is not null;

-- RLS already refuses writes; remove the unused table rights as well.
revoke insert, update, delete, truncate on public.wallet_transactions from authenticated, anon;

-- Returns the new balance.
create or replace function public.adjust_buyer_wallet(
  p_company uuid, p_buyer uuid, p_direction text, p_amount numeric, p_reason text, p_request uuid
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_id uuid;
begin
  if not internal.is_platform_owner(p_company) then
    raise exception 'wallet_not_allowed' using errcode = '42501';
  end if;
  if p_direction is null or p_direction not in ('credit', 'debit')
     or p_amount is null or not (p_amount > 0 and p_amount <= 50000) or p_amount <> round(p_amount, 2)
     or char_length(v_reason) not between 3 and 200 or p_request is null then
    raise exception 'wallet_bad_input';
  end if;
  -- Buyers only: never suppliers (so never the owner's own account), staff,
  -- admins or an account closed by joining.
  if not exists (select 1 from public.profiles p join auth.users u on u.id = p.id
                  where p.id = p_buyer and p.user_type = 'buyer'
                    and (nullif(u.email, '') is not null or nullif(u.phone, '') is not null))
     or exists (select 1 from public.companies where owner_id = p_buyer)
     or exists (select 1 from public.company_members where user_id = p_buyer) then
    raise exception 'wallet_not_allowed' using errcode = '42501';
  end if;

  -- Same lock as checkout, so money can't be spent and removed at once.
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_buyer::text));
  if exists (select 1 from public.wallet_transactions where request_id = p_request) then
    return internal.wallet_balance(p_buyer);
  end if;
  if p_direction = 'debit' and internal.wallet_balance(p_buyer) < p_amount then
    raise exception 'wallet_too_low';
  end if;

  insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference, request_id)
  values (p_buyer, p_direction, p_amount, 'supplier_adjustment', v_reason, 'Direct2Hub', p_request)
  returning id into v_id;
  insert into public.audit_logs (actor_id, entity_type, entity_id, action, meta)
  values ((select auth.uid()), 'profiles', p_buyer,
          case p_direction when 'credit' then 'wallet_added' else 'wallet_removed' end,
          jsonb_build_object('amount', p_amount, 'reason', v_reason, 'transaction', v_id));
  return internal.wallet_balance(p_buyer);
end;
$$;
revoke all on function public.adjust_buyer_wallet(uuid, uuid, text, numeric, text, uuid) from public, anon;
grant execute on function public.adjust_buyer_wallet(uuid, uuid, text, numeric, text, uuid) to authenticated;

-- A buyer's balance and latest 50 entries; nothing for anyone but the owner.
create or replace function public.platform_wallet(p_company uuid, p_buyer uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when internal.is_platform_owner(p_company) then jsonb_build_object(
    'balance', internal.wallet_balance(p_buyer),
    'entries', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (
        select id, direction, amount, reason, description, reference, created_at
          from public.wallet_transactions
         where user_id = p_buyer
         order by created_at desc limit 50) t), '[]'::jsonb)) end;
$$;
revoke all on function public.platform_wallet(uuid, uuid) from public, anon;
grant execute on function public.platform_wallet(uuid, uuid) to authenticated;
