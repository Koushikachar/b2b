-- Open the D2H Select shop to customers (owner's decision, 2026-12-08).
-- Its own catalogue, cart (minimum Rs 6,000) and DSELECT order numbers were
-- set up in 20261208010000_select_second_shop.sql; this only makes its
-- products visible through the storefront_open checks.
update public.stores
   set storefront_open = true
 where slug = 'd2h-select';
