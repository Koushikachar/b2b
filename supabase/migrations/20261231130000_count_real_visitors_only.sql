-- The dashboard counts customers and guests only. Visits of the team (and test visits)
-- are kept but marked, and the analytics leave marked ones out.

alter table public.storefront_events
  add column if not exists excluded_as text check (excluded_as in ('team', 'test'));

comment on column public.storefront_events.excluded_as is
  'Why the visit is left out of analytics; null = a real customer or guest.';

/** Someone who works on the shops: any account that is not a plain buyer, or belongs to a company. */
create or replace function internal.is_team(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = p_user and user_type <> 'buyer')
      or exists (select 1 from public.companies where owner_id = p_user)
      or exists (select 1 from public.company_members where user_id = p_user);
$$;
revoke execute on function internal.is_team(uuid) from public, anon, authenticated;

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

  if new.buyer_id is null then
    -- Signed out, in a browser the team uses.
    new.excluded_as := (
      select excluded_as from public.storefront_events
       where supplier_id = new.supplier_id and session_id = new.session_id and excluded_as is not null
       limit 1);
  elsif internal.is_team(new.buyer_id) then
    new.excluded_as := 'team';
    -- What this browser did before signing in was the team too.
    update public.storefront_events
       set excluded_as = 'team'
     where supplier_id = new.supplier_id and session_id = new.session_id
       and buyer_id is null and excluded_as is null;
  end if;
  return new;
end;
$$;

update public.storefront_events
   set excluded_as = 'team'
 where buyer_id is not null and excluded_as is null and internal.is_team(buyer_id);

update public.storefront_events e
   set excluded_as = 'team'
 where e.buyer_id is null and e.excluded_as is null
   and exists (
     select 1 from public.storefront_events t
      where t.supplier_id = e.supplier_id and t.session_id = e.session_id and t.excluded_as = 'team');
