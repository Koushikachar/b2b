-- Analytics > What customers sell shows who chose which categories (owner request, 2026-12-30), so the
-- dashboard may read the ids closed in 20261226120000. Row security (shop_interests_select) still
-- limits the rows to the shop's own team; customers and visitors see none.
grant select (visitor_id, buyer_id) on public.shop_interests to authenticated;
