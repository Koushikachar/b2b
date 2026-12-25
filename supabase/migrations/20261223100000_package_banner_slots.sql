-- Package home images (top banners, category tiles, industry tiles), managed in Dashboard → Banners.
alter table public.home_banners
  drop constraint if exists home_banners_slot_check;

alter table public.home_banners
  add constraint home_banners_slot_check
  check (slot in (
    'hero', 'promo', 'deal', 'under_9', 'under_49', 'under_99', 'under_199',
    'popup_desktop', 'popup_mobile',
    'deal_mobile', 'under_9_mobile', 'under_49_mobile', 'under_99_mobile', 'under_199_mobile',
    'package_hero', 'package_category', 'package_industry'
  ));
