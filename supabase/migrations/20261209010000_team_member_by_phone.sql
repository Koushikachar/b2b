-- Add a team member by mobile number (owner, 2026-12-09). Nothing is sent to
-- them: they sign in with that number whenever they like. A member now has an
-- email, a mobile number, or both.

alter table public.company_members
  add column if not exists phone text
    constraint company_members_phone_format check (phone is null or phone ~ '^[6-9][0-9]{9}$');
alter table public.company_members alter column email drop not null;
alter table public.company_members
  add constraint company_members_email_or_phone check (email is not null or phone is not null);

-- The account that signs in with this mobile number (auth stores it as
-- 91XXXXXXXXXX). Same rules as staff_candidate: only a company owner may look
-- up, and it returns only what adding a member needs.
create or replace function public.staff_candidate_by_phone(p_phone text)
returns table (user_id uuid, user_type text, owns_company_id uuid, email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_company_id uuid;
begin
  select id into v_company_id
  from public.companies
  where owner_id = (select auth.uid());
  if v_company_id is null then
    raise exception 'Not your company';
  end if;
  if coalesce(p_phone, '') !~ '^[6-9][0-9]{9}$' then
    return;
  end if;
  return query
    select p.id, p.user_type, c.id, p.email
    from auth.users u
    join public.profiles p on p.id = u.id
    left join public.companies c on c.owner_id = p.id
    where u.phone = '91' || p_phone;
end;
$$;

revoke all on function public.staff_candidate_by_phone(text) from public, anon;
grant execute on function public.staff_candidate_by_phone(text) to authenticated;
