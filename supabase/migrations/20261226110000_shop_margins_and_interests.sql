-- Owner, 2026-12-26: a margin change in Core must not touch Select or Package.
-- Until now one number (companies.margin_pct) served every shop.
create table public.company_store_margins (
  company_id uuid not null references public.companies(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  margin_pct numeric not null check (margin_pct >= 0 and margin_pct <= 100),
  updated_at timestamptz not null default now(),
  primary key (company_id, store_id)
);

-- Start every shop at the margin it has today: no price changes.
insert into public.company_store_margins (company_id, store_id, margin_pct)
select distinct p.supplier_id, p.store_id,
       case when s.slug = 'ecom-package' then 0 else coalesce(c.margin_pct, 0) end
  from public.products p
  join public.stores s on s.id = p.store_id
  join public.companies c on c.id = p.supplier_id;

alter table public.company_store_margins enable row level security;
revoke all on public.company_store_margins from anon, authenticated;
-- Private like the base prices: the company and admins read it, only the owner changes it.
grant select, update (margin_pct, updated_at) on public.company_store_margins to authenticated;
create policy company_store_margins_select on public.company_store_margins for select to authenticated
  using (internal.is_admin() or internal.is_company_staff(company_id)
         or exists (select 1 from public.companies c where c.id = company_id and c.owner_id = (select auth.uid())));
create policy company_store_margins_update on public.company_store_margins for update to authenticated
  using (exists (select 1 from public.companies c where c.id = company_id and c.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.companies c where c.id = company_id and c.owner_id = (select auth.uid())));

-- The shop's own margin first; the old single margin only where a shop has none.
do $migration$
declare
  def text := pg_get_viewdef('public.storefront_prices'::regclass);
  own constant text := '( SELECT m.margin_pct FROM public.company_store_margins m WHERE m.company_id = p.supplier_id AND m.store_id = p.store_id)';
  edits text[][] := array[
    ['THEN (0)::numeric', 'THEN COALESCE(' || own || ', (0)::numeric)'],
    ['ELSE c.margin_pct', 'ELSE COALESCE(' || own || ', c.margin_pct)']
  ];
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    if (length(def) - length(replace(def, edits[i][1], ''))) <> length(edits[i][1]) then
      raise exception 'storefront_prices changed: edit % does not match exactly once', i;
    end if;
    def := replace(def, edits[i][1], edits[i][2]);
  end loop;
  execute 'create or replace view public.storefront_prices as ' || def;
end
$migration$;

-- "Which products do you sell most?": one answer per visitor and shop.
-- Written by the server only; the shop's own team reads it in Analytics.
create table public.shop_interests (
  visitor_id text not null check (length(visitor_id) between 8 and 80),
  store_id uuid not null references public.stores(id) on delete cascade,
  choice text not null check (length(choice) between 1 and 60),
  other_text text check (length(other_text) <= 80),
  buyer_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (visitor_id, store_id)
);
create index shop_interests_store_idx on public.shop_interests (store_id, created_at desc);
create index shop_interests_buyer_idx on public.shop_interests (buyer_id);
alter table public.shop_interests enable row level security;
revoke all on public.shop_interests from anon, authenticated;
grant select on public.shop_interests to authenticated;
create policy shop_interests_select on public.shop_interests for select to authenticated
  using (internal.is_admin() or exists (
    select 1 from public.company_store_margins m
     where m.store_id = shop_interests.store_id
       and (internal.is_company_staff(m.company_id)
            or exists (select 1 from public.companies c where c.id = m.company_id and c.owner_id = (select auth.uid())))));
