-- Audience (owner request, 2026-12-03): everyone who orders from a supplier
-- shows in that supplier's Audience. Nothing added them before.
create or replace function internal.add_order_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.store_customers (supplier_id, buyer_id, name, phone, email, city, source)
  select new.supplier_id, new.buyer_id,
         coalesce(nullif(trim(new.delivery ->> 'fullName'), ''), nullif(p.full_name, ''), 'Customer'),
         coalesce(nullif(new.delivery ->> 'phone', ''), p.phone, ''),
         nullif(p.email, ''), nullif(trim(new.delivery ->> 'city'), ''), 'order'
    from public.profiles p
   where p.id = new.buyer_id
     and not exists (select 1 from public.store_customers s
                      where s.supplier_id = new.supplier_id and s.buyer_id = new.buyer_id);
  return null;
exception when others then
  -- A contact row must never stop an order.
  raise warning 'add_order_customer: %', sqlerrm;
  return null;
end;
$$;
revoke all on function internal.add_order_customer() from public, anon, authenticated;

drop trigger if exists add_order_customer on public.orders;
create trigger add_order_customer after insert on public.orders
  for each row execute function internal.add_order_customer();

-- Customers from before today: their latest address, dated by first order.
insert into public.store_customers (supplier_id, buyer_id, name, phone, email, city, source, created_at)
select distinct on (o.supplier_id, o.buyer_id) o.supplier_id, o.buyer_id,
       coalesce(nullif(trim(o.delivery ->> 'fullName'), ''), nullif(p.full_name, ''), 'Customer'),
       coalesce(nullif(o.delivery ->> 'phone', ''), p.phone, ''),
       nullif(p.email, ''), nullif(trim(o.delivery ->> 'city'), ''), 'order',
       min(o.created_at) over (partition by o.supplier_id, o.buyer_id)
  from public.orders o join public.profiles p on p.id = o.buyer_id
 where not exists (select 1 from public.store_customers s
                    where s.supplier_id = o.supplier_id and s.buyer_id = o.buyer_id)
 order by o.supplier_id, o.buyer_id, o.created_at desc;

-- Same view and row filter; adds whether the number is verified and whether
-- the buyer allows marketing messages.
create or replace view public.order_buyer_details as
select o.id as order_id, o.supplier_id, p.full_name, p.phone, p.gstin, p.gst_business_name,
       p.gst_address, p.no_gstin, p.business_type, p.phone_verified, p.marketing_opt_in
from public.orders o
join public.profiles p on p.id = o.buyer_id
where exists (
  select 1 from public.companies c
  where c.id = o.supplier_id
    and (c.owner_id = (select auth.uid())
      or exists (select 1 from public.company_members m
                  where m.company_id = c.id and m.user_id = (select auth.uid())))
);
