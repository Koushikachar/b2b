-- Store visits per shop: each storefront event records the shop (Core or
-- Select) it happened in, so the supplier dashboard can show visits and
-- conversion for the active store only.

alter table public.storefront_events
  add column if not exists store_id uuid references public.stores(id) on delete set null;

-- Past events: the product's shop; events without a product (orders) were all
-- Core, the only open shop until now.
update public.storefront_events e
   set store_id = coalesce(
         (select p.store_id from public.products p where p.id = e.product_id),
         (select id from public.stores where slug = 'd2h-core'))
 where e.store_id is null;

create or replace function internal.storefront_event_store()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A product event belongs to its product's shop. Events without a product
  -- (orders) bring their shop from the writer; Core when none was given.
  if new.product_id is not null then
    new.store_id := coalesce((select store_id from public.products where id = new.product_id), new.store_id);
  end if;
  if new.store_id is null then
    new.store_id := (select id from public.stores where slug = 'd2h-core');
  end if;
  return new;
end;
$$;

drop trigger if exists storefront_event_store on public.storefront_events;
create trigger storefront_event_store before insert on public.storefront_events
  for each row execute function internal.storefront_event_store();

create index if not exists storefront_events_supplier_store_created_idx
  on public.storefront_events (supplier_id, store_id, created_at);
