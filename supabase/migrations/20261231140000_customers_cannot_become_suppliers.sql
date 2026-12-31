-- Any signed-in customer could make themselves a supplier: link their account to every
-- shop, or create a company (approved automatically) and publish products from it.
-- Now only an administrator creates companies, and only their owners and team members
-- (added by the owner) can be suppliers.

create or replace function internal.belongs_to_company(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.companies where owner_id = p_user)
      or exists (select 1 from public.company_members where user_id = p_user);
$$;
revoke execute on function internal.belongs_to_company(uuid) from public, anon;
grant execute on function internal.belongs_to_company(uuid) to authenticated;

create or replace function internal.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_type is not distinct from old.user_type then
    return new;
  end if;
  if internal.is_admin() then
    return new;
  end if;
  if old.user_type = 'buyer' and new.user_type = 'supplier'
     and old.id = (select auth.uid()) and internal.belongs_to_company(old.id) then
    return new;
  end if;
  raise exception 'user_type change not permitted';
end;
$$;

drop policy if exists companies_insert_own on public.companies;

drop policy if exists account_stores_manage_own on public.account_stores;
create policy account_stores_select_own on public.account_stores
  for select to authenticated
  using (profile_id = (select auth.uid()));
create policy account_stores_insert_team on public.account_stores
  for insert to authenticated
  with check (profile_id = (select auth.uid()) and internal.belongs_to_company((select auth.uid())));
