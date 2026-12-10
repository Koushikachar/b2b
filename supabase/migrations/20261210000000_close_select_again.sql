-- Select stays preview-only (owner, 2026-12-10): 20261209020000 opened it by
-- mistake; this closes it again. Only accounts on store_previewers see it.
update public.stores
   set storefront_open = false
 where slug = 'd2h-select';
