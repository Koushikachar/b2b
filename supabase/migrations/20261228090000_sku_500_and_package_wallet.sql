-- Owner, 2026-12-28.
-- 1. SKUs may have 3 to 500 characters (was 50), as SKU_RE in lib/supplier/products.ts.
-- 2. Direct2Hub wallet money cannot be used on Package orders.
-- Edits the live functions in place; anything unexpected stops the migration.
do $migration$
declare
  edit record;
  def text;
begin
  for edit in select * from (values
      ('public', 'replace_product_variants', '{3,50}', '{3,500}'),
      ('public', 'replace_product_variants', '3-50 chars', '3-500 chars'),
      ('internal', 'validate_product_for_approval', '{3,50}', '{3,500}'),
      ('internal', 'validate_product_for_approval', '3-50 chars', '3-500 chars'),
      ('public', 'create_orders_from_cart', 'if p_use_wallet then', 'if p_use_wallet and v_store.slug <> ''ecom-package'' then')
    ) as x(schema_name, fn, old_text, new_text)
  loop
    select pg_get_functiondef(p.oid) into strict def
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = edit.schema_name and p.proname = edit.fn;
    if length(def) - length(replace(def, edit.old_text, '')) <> length(edit.old_text) then
      raise exception '% changed: "%" was not found exactly once', edit.fn, edit.old_text;
    end if;
    execute replace(def, edit.old_text, edit.new_text);
  end loop;
end
$migration$;
