-- Owner, 2026-12-28: sold-out products are listed only under "Out of stock"
-- (category slug "out-of-stock", lib/stock.ts), in every shop, and are not
-- counted in the other categories.
do $migration$
declare
  def text;
  view_name text;
  approved constant text := 'and product.is_hidden = false';
  any_category constant text := 'input.category_slug is null';
  visible constant text := '(p.is_hidden = false)';
begin
  select pg_get_functiondef(p.oid) into strict def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'list_storefront_products';
  if length(def) - length(replace(def, approved, '')) <> length(approved)
     or length(def) - length(replace(def, any_category, '')) <> length(any_category) then
    raise exception 'list_storefront_products changed';
  end if;
  def := replace(def, any_category, '(input.category_slug is null or input.category_slug = ''out-of-stock'')');
  def := replace(def, approved, approved
    || E'\n    and product.is_out_of_stock = (input.category_slug is not distinct from ''out-of-stock'')');
  execute def;

  foreach view_name in array array['category_product_counts', 'category_store_product_counts'] loop
    def := pg_get_viewdef(format('public.%I', view_name)::regclass);
    if length(def) - length(replace(def, visible, '')) <> length(visible) then
      raise exception '% changed', view_name;
    end if;
    execute format('create or replace view public.%I as %s', view_name,
      replace(def, visible, visible || ' and (p.is_out_of_stock = false)'));
  end loop;
end
$migration$;
