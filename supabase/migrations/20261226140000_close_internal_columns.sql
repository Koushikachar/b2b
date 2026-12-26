-- Security check, 2026-12-26: signed-out visitors could read a few internal
-- columns. No customer data was exposed; they are simply nobody's business.
do $migration$
declare
  t record;
  cols text;
begin
  for t in select * from (values
      ('products', array['reviewed_by', 'rejection_note']),
      ('delivery_videos', array['uploaded_by', 'source_path', 'error'])
    ) as x(tbl, hidden)
  loop
    -- Exactly the columns visitors can read today, without the internal ones.
    select string_agg(quote_ident(a.attname), ', ') into cols
      from pg_attribute a
     where a.attrelid = format('public.%I', t.tbl)::regclass and a.attnum > 0 and not a.attisdropped
       and has_column_privilege('anon', a.attrelid, a.attnum, 'select') and a.attname <> all (t.hidden);
    execute format('revoke select on public.%I from anon', t.tbl);
    execute format('grant select (%s) on public.%I to anon', cols, t.tbl);
  end loop;
end
$migration$;

-- Row level security already refuses these writes; visitors never need the right.
revoke insert, update, delete, truncate on public.stores from anon;
