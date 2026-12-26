-- A company's first product in a shop gives it a margin of its own there, so
-- the margin page works in every shop it ever sells in.
create or replace function internal.ensure_company_store_margin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.store_id is not null and new.supplier_id is not null then
    insert into public.company_store_margins (company_id, store_id, margin_pct)
    select c.id, s.id, case when s.slug = 'ecom-package' then 0 else coalesce(c.margin_pct, 0) end
      from public.companies c
      join public.stores s on s.id = new.store_id
     where c.id = new.supplier_id
    on conflict (company_id, store_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function internal.ensure_company_store_margin() from public, anon, authenticated;

create trigger products_ensure_store_margin
  after insert or update of store_id, supplier_id on public.products
  for each row execute function internal.ensure_company_store_margin();

-- The dashboard shows only the answers: visitor and buyer ids stay private.
revoke select on public.shop_interests from authenticated;
grant select (store_id, choice, other_text, created_at) on public.shop_interests to authenticated;
