-- A signed-in customer could read a product's base price (the supplier's cost) through the data API:
-- the lock-down of 20261030200000 had been undone for signed-in users. Closed again: everyone reads
-- customer prices from storefront_prices, a supplier's own team reads base prices from supplier_prices.
-- A column added to products later needs its own "grant select (column)".
set local lock_timeout = '5s';

do $$
declare
  v_columns text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum) into v_columns
    from pg_attribute
   where attrelid = 'public.products'::regclass and attnum > 0 and not attisdropped
     and attname not in ('price_per_unit', 'price_slabs', 'sample_price');
  revoke select on public.products from authenticated;
  revoke select (price_per_unit, price_slabs, sample_price) on public.products from authenticated;
  execute format('grant select (%s) on public.products to authenticated', v_columns);
end;
$$;
