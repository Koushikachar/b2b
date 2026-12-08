-- Category product counts per shop, so Core and Select each show their own
-- numbers on category tiles and menus. Same rules as category_product_counts
-- (approved, visible, live supplier, open shop), grouped by shop too.
create or replace view public.category_store_product_counts as
select cat.id as category_id,
       coalesce(p.store_id, (select s.id from public.stores s where s.slug = 'd2h-core')) as store_id,
       count(distinct p.id) as product_count
  from public.categories cat
  join public.products p
    on (p.category_id = cat.id or p.secondary_category_id = cat.id)
   and p.status = 'approved'
   and p.is_hidden = false
   and (p.store_id is null or p.store_id in (select s.id from public.stores s where s.storefront_open))
  join public.storefront_suppliers supplier on supplier.id = p.supplier_id
 where cat.is_active = true
 group by cat.id, 2;

grant select on public.category_store_product_counts to anon, authenticated;
