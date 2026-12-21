-- Publish D2H Select (owner, 2026-12-21: "select can be seen by all now").
-- The preview list stays but has no effect while the shop is open.
update public.stores
   set storefront_open = true
 where slug = 'd2h-select';
