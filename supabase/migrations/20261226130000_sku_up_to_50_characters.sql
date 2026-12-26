-- SKUs may have 3 to 50 characters (owner, 2026-12-26; was 30). Same limit as
-- SKU_RE in lib/supplier/products.ts. Edits the two live functions in place;
-- anything unexpected stops the migration.
do $migration$
declare
  fn record;
  def text;
  done int := 0;
begin
  for fn in
    select p.oid, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'public' and p.proname = 'replace_product_variants')
        or (n.nspname = 'internal' and p.proname = 'validate_product_for_approval')
  loop
    def := pg_get_functiondef(fn.oid);
    if (length(def) - length(replace(def, '{3,30}', ''))) <> length('{3,30}')
       or (length(def) - length(replace(def, '3-30 chars', ''))) <> length('3-30 chars') then
      raise exception '% changed: the SKU limit was not found exactly once', fn.proname;
    end if;
    execute replace(replace(def, '{3,30}', '{3,50}'), '3-30 chars', '3-50 chars');
    done := done + 1;
  end loop;
  if done <> 2 then
    raise exception 'Expected 2 functions with a SKU limit, found %', done;
  end if;
end
$migration$;
