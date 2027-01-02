-- Dashboard → Checkouts: who opened the checkout, with the products and prices they saw, so the
-- team can follow up when no order came. Written by the server only (lib/buyer/checkout-start.ts).
create table public.checkout_starts (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  supplier_id uuid not null references public.companies(id) on delete cascade,
  -- [{product_id, title, quantity, total}], without GST
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checkout_starts_store_idx on public.checkout_starts (store_id, updated_at desc);
create index checkout_starts_buyer_idx on public.checkout_starts (buyer_id, store_id, updated_at desc);

alter table public.checkout_starts enable row level security;
revoke all on public.checkout_starts from anon, authenticated;
grant select on public.checkout_starts to authenticated;
-- Customers read their own ("Download my data"); the team reads through platform_checkouts.
create policy checkout_starts_own on public.checkout_starts for select to authenticated
  using (buyer_id = (select auth.uid()));

create function public.platform_checkouts(p_company uuid, p_store uuid)
returns table (
  id uuid, buyer_id uuid, items jsonb, started_at timestamptz, updated_at timestamptz, marketing boolean, order_reference text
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
           order by o.created_at limit 1)
    from public.checkout_starts s
    join public.profiles b on b.id = s.buyer_id
    join auth.users u on u.id = s.buyer_id
   where p_company = '0d7e57e1-afa2-46ea-937d-49b06edc360a'
     and (exists (select 1 from public.companies c where c.id = p_company and c.owner_id = (select auth.uid()))
          or exists (select 1 from public.company_members m
                      where m.company_id = p_company and m.user_id = (select auth.uid()) and m.role = 'supplier'))
     and s.supplier_id = p_company
     and s.store_id = p_store
     and not internal.is_team(s.buyer_id)
     and coalesce(u.email, '') not like '%@example.com'
$$;
revoke all on function public.platform_checkouts(uuid, uuid) from public, anon;
grant execute on function public.platform_checkouts(uuid, uuid) to authenticated;
