-- Dropship sells at its base price: no margin (owner request, 2026-12-30). Undo: set margin_pct back to 50.
update public.company_store_margins set margin_pct = 0
 where store_id = (select id from public.stores where slug = 'dropshopping');
