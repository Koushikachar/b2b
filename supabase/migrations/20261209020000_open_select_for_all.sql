-- Open D2H Select to everyone (owner, 2026-12-09). It was preview-only while
-- products were added and tested (20261208030000_select_preview_only.sql).
-- The preview list stays; it simply has no effect while the shop is open.
update public.stores
   set storefront_open = true
 where slug = 'd2h-select';
