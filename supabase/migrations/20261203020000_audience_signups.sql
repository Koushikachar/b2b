-- Audience (owner request, 2026-12-03): people who logged in but have not
-- ordered. Platform-wide personal data, so ONLY Direct2Hub's own company gets
-- it, named by id (a company name or store can be changed by its supplier),
-- and only its owner or a full-access ('supplier') team member, the same people
-- store_customers is open to.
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
         coalesce(nullif(p.full_name, ''), nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'Customer'),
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
     and (u.banned_until is null or u.banned_until < now())
     and not exists (select 1 from public.company_members m where m.user_id = p.id)
     and not exists (select 1 from public.store_customers s
                      where s.supplier_id = p_company and s.buyer_id = p.id)
   order by p.created_at desc, p.id;
$$;

revoke all on function public.platform_signups(uuid) from public, anon;
grant execute on function public.platform_signups(uuid) to authenticated;
