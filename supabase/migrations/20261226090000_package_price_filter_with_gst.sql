-- Package shows every price with GST included, so its price filter and price
-- sort must compare that amount too. Core and Select keep comparing the price
-- they show (without GST). Edits the live function text in place, like
-- 20261221130000: anything unexpected stops the migration.
do $migration$
declare
  def text := pg_get_functiondef(
    'public.list_storefront_products(text,text,text,numeric,numeric,integer,integer,boolean,boolean,boolean,uuid[],jsonb,integer,uuid)'::regprocedure
  );
  edits text[][] := array[
    ['    p_store_id as store_id,',
     '    p_store_id as store_id,' || chr(10) ||
     '    (select s.id from public.stores s where s.slug = ''ecom-package'') as package_store_id,'],
    ['when ''price_asc'' then price.customer_price', 'when ''price_asc'' then shown.price'],
    ['when ''price_desc'' then price.customer_price', 'when ''price_desc'' then shown.price'],
    ['  left join lateral (' || chr(10) || '    select case when sum(word.points)',
     '  cross join lateral (' || chr(10) ||
     '    select case when product.store_id = input.package_store_id' || chr(10) ||
     '      then round(price.customer_price * (100 + coalesce(product.gst_rate, 0)) / 100, 2)' || chr(10) ||
     '      else price.customer_price end as price' || chr(10) ||
     '  ) shown' || chr(10) ||
     '  left join lateral (' || chr(10) || '    select case when sum(word.points)'],
    ['price.customer_price >= p_min_price', 'shown.price >= p_min_price'],
    ['price.customer_price <= p_max_price', 'shown.price <= p_max_price']
  ];
  i int;
begin
  def := replace(def, chr(13), '');
  for i in 1 .. array_length(edits, 1) loop
    if (length(def) - length(replace(def, edits[i][1], ''))) <> length(edits[i][1]) then
      raise exception 'list_storefront_products changed: edit % does not match exactly once', i;
    end if;
    def := replace(def, edits[i][1], edits[i][2]);
  end loop;
  execute def;
end
$migration$;
