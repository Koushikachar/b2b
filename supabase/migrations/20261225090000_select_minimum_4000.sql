-- Select, owner 2026-12-25: the minimum order is Rs 4,000 (was Rs 6,000). The cart and checkout read this value.
update public.stores set min_order_value = 4000 where slug = 'd2h-select';
