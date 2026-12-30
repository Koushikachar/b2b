-- Dropship goes live for its preview accounts: 50% margin (Products > Margin changes it), a copy of every
-- Select product, and the triggers that keep the copies in step. Everyone else still sees "Soon"
-- (stores.storefront_open stays false).
-- Undo: drop the three sync triggers, then delete products with source_product_id.
set local lock_timeout = '5s';
set local app.dropship_backfill = 'on';

insert into public.company_store_margins (company_id, store_id, margin_pct)
select distinct p.supplier_id, d.id, 50
  from public.products p
  join public.stores s on s.id = p.store_id and s.slug = 'd2h-select'
  cross join (select id from public.stores where slug = 'dropshopping') d
on conflict (company_id, store_id) do update set margin_pct = 50;

insert into public.products (
      store_id, source_product_id,
      supplier_id, category_id, title, description, brand, seller_sku, hsn_code, unit, price_per_unit,
      moq, stock_qty, price_slabs, negotiable, sample_available, sample_price, lead_time_days, gst_rate,
      attributes, certifications, packaging_details, warranty_return, youtube_url, youtube_id, status,
      rejection_note, submitted_at, reviewed_by, created_at, reviewed_at, seo_title, seo_description,
      seo_image_path, is_hidden, carton_units, carton_dimensions, carton_weight_kg, is_winning,
      is_hot_selling, mrp, is_out_of_stock, secondary_category_id, winning_rank, hot_rank, category_ranks
)
select d.id, p.id,
      p.supplier_id, p.category_id, p.title, p.description, p.brand, p.seller_sku, p.hsn_code, p.unit,
      p.price_per_unit, p.moq, p.stock_qty, p.price_slabs, p.negotiable, p.sample_available,
      p.sample_price, p.lead_time_days, p.gst_rate, p.attributes, p.certifications, p.packaging_details,
      p.warranty_return, p.youtube_url, p.youtube_id, p.status, p.rejection_note, p.submitted_at,
      p.reviewed_by, p.created_at, p.reviewed_at, p.seo_title, p.seo_description, p.seo_image_path,
      p.is_hidden, p.carton_units, p.carton_dimensions, p.carton_weight_kg, p.is_winning,
      p.is_hot_selling, p.mrp, p.is_out_of_stock, p.secondary_category_id, p.winning_rank, p.hot_rank,
      p.category_ranks
  from public.products p
  join public.stores s on s.id = p.store_id and s.slug = 'd2h-select'
  cross join (select id from public.stores where slug = 'dropshopping') d
on conflict (source_product_id) do nothing;

insert into public.product_variants (product_id, label, attrs, seller_sku, price, moq, stock_qty, image_index, sort)
select c.id, v.label, v.attrs, v.seller_sku, v.price, v.moq, v.stock_qty, v.image_index, v.sort
  from public.product_variants v join public.products c on c.source_product_id = v.product_id
on conflict (product_id, seller_sku) do nothing;

insert into public.product_images (product_id, path, sort, alt)
select c.id, i.path, i.sort, i.alt
  from public.product_images i join public.products c on c.source_product_id = i.product_id;

create constraint trigger sync_dropship after insert or update on public.products
  deferrable initially deferred for each row when (new.source_product_id is null) execute function internal.sync_dropship();
create constraint trigger sync_dropship after insert or update or delete on public.product_variants
  deferrable initially deferred for each row execute function internal.sync_dropship();
create constraint trigger sync_dropship after insert or update or delete on public.product_images
  deferrable initially deferred for each row execute function internal.sync_dropship();
