-- Orders need an SMS-verified mobile number (owner request, 2026-12-03). The
-- website already refuses; this stops someone calling the database directly.
-- Apply only together with the website that asks for the number.
create or replace function internal.require_verified_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Server jobs (no signed-in user) and admins are not buyers ordering.
  if (select auth.uid()) is null or internal.is_admin() then
    return new;
  end if;
  -- A login token outlives a block by up to an hour.
  if exists (select 1 from auth.users where id = new.buyer_id and banned_until > now()) then
    raise exception 'This account is suspended.';
  end if;
  -- Being a "supplier" is not enough (a buyer can set that type themselves):
  -- only a verified company's owner or a team member is exempt.
  if exists (select 1 from public.profiles where id = new.buyer_id and phone_verified)
     or exists (select 1 from public.companies where owner_id = new.buyer_id and kyb_status = 'verified')
     or exists (select 1 from public.company_members where user_id = new.buyer_id) then
    return new;
  end if;
  raise exception 'Verify your mobile number to place an order.';
end;
$$;
revoke all on function internal.require_verified_phone() from public, anon, authenticated;

drop trigger if exists require_verified_phone on public.orders;
create trigger require_verified_phone before insert on public.orders
  for each row execute function internal.require_verified_phone();

-- "Verified" can't be claimed when a profile row is created either (changes
-- are already guarded by guard_profile_phone_verified).
create or replace function internal.new_profile_not_verified()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce((select auth.role()), '') in ('authenticated', 'anon') then
    new.phone_verified := false;
  end if;
  return new;
end;
$$;

drop trigger if exists new_profile_not_verified on public.profiles;
create trigger new_profile_not_verified before insert on public.profiles
  for each row execute function internal.new_profile_not_verified();
