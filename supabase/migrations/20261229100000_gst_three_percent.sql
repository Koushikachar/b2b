-- Jewellery is taxed at 3% GST. Undo: put the old list back after moving any 3% product.
set lock_timeout = '3s';

alter table public.products drop constraint products_gst_check;
alter table public.products add constraint products_gst_check check (gst_rate in (0, 3, 5, 12, 18, 28));

-- The approval check has the same list; only the list changes.
do $$
declare
  v_def text := pg_get_functiondef((
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'internal' and p.proname = 'validate_product_for_approval'));
begin
  if position('(0, 5, 12, 18, 28)' in v_def) = 0 then
    raise exception 'GST list not found in validate_product_for_approval';
  end if;
  execute replace(v_def, '(0, 5, 12, 18, 28)', '(0, 3, 5, 12, 18, 28)');
end $$;
