-- Suspend / ban buyers (owner request, 2026-12-03). Platform-wide power, so
-- only the OWNER of Direct2Hub's own company (by id) has it. Nothing is
-- deleted and it can be undone.
create or replace function internal.is_platform_owner(p_company uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_company = '0d7e57e1-afa2-46ea-937d-49b06edc360a'
     and exists (select 1 from public.companies c
                  where c.id = p_company and c.owner_id = (select auth.uid()));
$$;
revoke all on function internal.is_platform_owner(uuid) from public, anon, authenticated;

create or replace function public.set_buyer_block(p_company uuid, p_buyer uuid, p_days integer, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_until timestamptz;
begin
  if not internal.is_platform_owner(p_company) then
    raise exception 'block_not_allowed' using errcode = '42501';
  end if;
  -- 0 = allow again, 7 / 30 = suspend, -1 = ban.
  if p_days is null or p_days not in (0, 7, 30, -1) or length(trim(coalesce(p_reason, ''))) > 300
     or (p_days <> 0 and length(trim(coalesce(p_reason, ''))) < 3) then
    raise exception 'block_bad_input';
  end if;
  -- Buyers only: never suppliers, staff or admins. An account without any login
  -- was closed when two accounts were joined and stays closed.
  if not exists (select 1 from public.profiles p join auth.users u on u.id = p.id
                  where p.id = p_buyer and p.user_type = 'buyer'
                    and (nullif(u.email, '') is not null or nullif(u.phone, '') is not null))
     or exists (select 1 from public.companies where owner_id = p_buyer)
     or exists (select 1 from public.company_members where user_id = p_buyer) then
    raise exception 'block_not_allowed' using errcode = '42501';
  end if;

  v_until := case p_days when 0 then null when -1 then timestamptz '2999-12-31'
                         else now() + make_interval(days => p_days) end;
  update auth.users set banned_until = v_until, updated_at = now() where id = p_buyer;
  if v_until is not null then
    delete from auth.sessions where user_id = p_buyer; -- signed out everywhere
  end if;
  insert into public.audit_logs (actor_id, entity_type, entity_id, action, meta)
  values ((select auth.uid()), 'profiles', p_buyer,
          case p_days when 0 then 'buyer_unblocked' when -1 then 'buyer_banned' else 'buyer_suspended' end,
          jsonb_build_object('days', p_days, 'reason', trim(coalesce(p_reason, ''))));
end;
$$;
revoke all on function public.set_buyer_block(uuid, uuid, integer, text) from public, anon;
grant execute on function public.set_buyer_block(uuid, uuid, integer, text) to authenticated;

create or replace function public.platform_blocks(p_company uuid)
returns table (buyer_id uuid, blocked_until timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.banned_until from auth.users u
   where internal.is_platform_owner(p_company) and u.banned_until > now()
     and (nullif(u.email, '') is not null or nullif(u.phone, '') is not null)
   order by u.id;
$$;
revoke all on function public.platform_blocks(uuid) from public, anon;
grant execute on function public.platform_blocks(uuid) to authenticated;

-- Sign-ups: blocked people stay listed (so they can be allowed again), closed
-- and test accounts don't (example.com is reserved, so never a customer), and
-- the number is no longer used as a name.
create or replace function public.platform_signups(p_company uuid)
returns table (
  id uuid, name text, phone text, email text, phone_verified boolean,
  gstin text, business_type text, marketing boolean, created_at timestamptz, last_login_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id,
         coalesce(
           nullif(trim(p.full_name), ''),
           nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')), ''),
           (select nullif(trim(a.full_name), '') from public.buyer_addresses a
             where a.buyer_id = p.id order by a.is_default desc, a.id limit 1),
           nullif(initcap(trim(regexp_replace(split_part(coalesce(u.email, ''), '@', 1), '[._-]+', ' ', 'g'))), ''),
           'Name not added'),
         coalesce(p.phone, ''), nullif(u.email, ''), coalesce(p.phone_verified, false),
         p.gstin, p.business_type, coalesce(p.marketing_opt_in, false), p.created_at, u.last_sign_in_at
    from public.profiles p
    join auth.users u on u.id = p.id
   where p_company = '0d7e57e1-afa2-46ea-937d-49b06edc360a'
     and (exists (select 1 from public.companies c
                   where c.id = p_company and c.owner_id = (select auth.uid()))
       or exists (select 1 from public.company_members m
                   where m.company_id = p_company and m.user_id = (select auth.uid()) and m.role = 'supplier'))
     and p.user_type = 'buyer'
     and u.last_sign_in_at is not null
     and (nullif(u.email, '') is not null or nullif(u.phone, '') is not null)
     and coalesce(u.email, '') not like '%@example.com'
     and not exists (select 1 from public.company_members m where m.user_id = p.id)
     and not exists (select 1 from public.store_customers s
                      where s.supplier_id = p_company and s.buyer_id = p.id)
   order by p.created_at desc, p.id;
$$;
revoke all on function public.platform_signups(uuid) from public, anon;
grant execute on function public.platform_signups(uuid) to authenticated;
