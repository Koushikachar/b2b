-- Short marketing questions ("Which state are you from?"), asked one at a time after a customer
-- has said what they sell. One answer per customer and question, for all shops together.
-- The questions and their choices: lib/buyer/questions.ts. Written by the server only.
create table public.buyer_answers (
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  question text not null check (length(question) between 1 and 40),
  answers text[] not null check (cardinality(answers) between 1 and 20),
  created_at timestamptz not null default now(),
  primary key (buyer_id, question)
);
create index buyer_answers_created_idx on public.buyer_answers (created_at desc);

alter table public.buyer_answers enable row level security;
revoke all on public.buyer_answers from anon, authenticated;
grant select on public.buyer_answers to authenticated;

-- Customers read their own. Direct2Hub's owner and full-access team read everyone's.
create policy buyer_answers_select on public.buyer_answers for select to authenticated
  using (
    buyer_id = (select auth.uid())
    or (select internal.is_admin())
    or exists (
      select 1 from public.companies c
       where c.id = '0d7e57e1-afa2-46ea-937d-49b06edc360a' and c.owner_id = (select auth.uid()))
    or exists (
      select 1 from public.company_members m
       where m.company_id = '0d7e57e1-afa2-46ea-937d-49b06edc360a'
         and m.user_id = (select auth.uid()) and m.role = 'supplier')
  );
