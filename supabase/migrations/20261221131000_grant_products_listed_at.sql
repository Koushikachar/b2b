-- products columns are granted one by one; lists sort by listed_at.
grant select (listed_at) on public.products to anon, authenticated;
