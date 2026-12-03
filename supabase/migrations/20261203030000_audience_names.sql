-- Audience names: most sign-ups have no profile name, but their Google account
-- or a saved address has one. Last resort: email name, then the mobile number.
-- Same access rule as 20261203020000 (Direct2Hub's own company only).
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
           nullif('+91 ' || p.phone, '+91 '),
           'Customer'),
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
