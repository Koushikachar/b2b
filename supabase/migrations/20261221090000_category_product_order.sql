-- Products can be ranked independently in their primary and secondary categories.
alter table public.products add column if not exists category_ranks jsonb not null default '{}'::jsonb;
grant select (category_ranks) on public.products to anon, authenticated;

create or replace function public.set_category_product_order(
  p_category_id uuid, p_supplier_id uuid, p_store_id uuid, p_ids uuid[]
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  affected integer;
begin
  if coalesce(cardinality(p_ids), 0) = 0 then
    raise exception 'No products selected';
  end if;

  update public.products as p
    set category_ranks = jsonb_set(p.category_ranks,
      array['c' || replace(p_category_id::text, '-', '')], to_jsonb(item.position))
    from unnest(p_ids) with ordinality as item(id, position)
    where p.id = item.id and p.store_id = p_store_id and p.supplier_id = p_supplier_id
      and p.status = 'approved' and p.is_hidden = false
      and p_category_id in (p.category_id, p.secondary_category_id);
  get diagnostics affected = row_count;
  if affected <> cardinality(p_ids) then
    raise exception 'Products changed or are outside this category';
  end if;
end;
$$;

revoke all on function public.set_category_product_order(uuid, uuid, uuid, uuid[]) from public, anon;
grant execute on function public.set_category_product_order(uuid, uuid, uuid, uuid[]) to authenticated;
