-- Owner, 2026-12-28: Select's stock follows the partner's stock list, and
-- "Which products do you sell most?" takes more than one answer.

-- Runs as the signed-in supplier, so row level security decides what may change.
create function public.set_select_stock(p_rows jsonb)
returns integer
language sql
security invoker
set search_path to ''
as $$
  with listed as (
    select x.id, greatest(x.qty, 0) as qty
      from jsonb_to_recordset(p_rows) as x(id uuid, qty integer)
     where x.qty is not null
  ), updated as (
    update public.products p
       set stock_qty = listed.qty, is_out_of_stock = (listed.qty = 0)
      from listed
     where p.id = listed.id
       and p.store_id = (select s.id from public.stores s where s.slug = 'd2h-select')
       and (p.stock_qty is distinct from listed.qty or p.is_out_of_stock <> (listed.qty = 0))
    returning 1
  )
  select count(*)::integer from updated;
$$;
revoke all on function public.set_select_stock(jsonb) from public, anon;
grant execute on function public.set_select_stock(jsonb) to authenticated;

-- One row per chosen category instead of one per visitor.
alter table public.shop_interests drop constraint shop_interests_pkey;
alter table public.shop_interests add primary key (visitor_id, store_id, choice);
