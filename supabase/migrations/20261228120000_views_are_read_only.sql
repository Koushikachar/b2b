-- Public views run with their owner's rights, so a write through a simple view
-- skips row level security on the table below it. They are for reading only.
do $migration$
declare
  view_name text;
begin
  for view_name in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'v'
  loop
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from public, anon, authenticated', view_name);
  end loop;
end
$migration$;

-- Fixed search path (Supabase security advisor); the bodies already name the schema.
alter function public.reserve_store_stock(uuid, uuid, text, integer) set search_path = '';
alter function public.release_store_stock(uuid, uuid, text, integer) set search_path = '';
alter function public.decrement_store_stock(uuid, uuid, text, integer) set search_path = '';
