-- The team's own checkouts come back marked, so the dashboard can say that they are left out.
-- (A test checkout by the team looked as if nothing had been recorded.)
drop function public.platform_checkouts(uuid, uuid);
create function public.platform_checkouts(p_company uuid, p_store uuid)
returns table (
  id uuid, buyer_id uuid, items jsonb, started_at timestamptz, updated_at timestamptz, marketing boolean, order_reference text, team boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.buyer_id, s.items, s.started_at, s.updated_at, coalesce(b.marketing_opt_in, true),
         -- The order this checkout became: the first one within a day of it.
         (select o.reference from public.orders o
           where o.buyer_id = s.buyer_id and o.store_id = s.store_id
             and o.created_at between s.started_at and s.updated_at + interval '24 hours'
           order by o.created_at limit 1),
         internal.is_team(s.buyer_id)
    from public.checkout_starts s
    join public.profiles b on b.id = s.buyer_id
    join auth.users u on u.id = s.buyer_id
   where p_company = '0d7e57e1-afa2-46ea-937d-49b06edc360a'
     and (exists (select 1 from public.companies c where c.id = p_company and c.owner_id = (select auth.uid()))
          or exists (select 1 from public.company_members m
                      where m.company_id = p_company and m.user_id = (select auth.uid()) and m.role = 'supplier'))
     and s.supplier_id = p_company
     and s.store_id = p_store
     and coalesce(u.email, '') not like '%@example.com'
$$;
revoke all on function public.platform_checkouts(uuid, uuid) from public, anon;
grant execute on function public.platform_checkouts(uuid, uuid) to authenticated;
