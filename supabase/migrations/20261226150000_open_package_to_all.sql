-- Publish D2H Package (owner, 2026-12-26: "everyone can see this, can order this").
-- The preview list stays but has no effect while the shop is open.
update public.stores
   set storefront_open = true
 where slug = 'ecom-package';
