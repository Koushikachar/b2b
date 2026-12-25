-- A Package price is for the complete pack. Leave other suppliers and stores unchanged.
create or replace view public.storefront_prices as
SELECT p.id AS product_id,
    round(p.price_per_unit * (1::numeric + pricing.margin_pct / 100::numeric), 2) AS customer_price,
        CASE
            WHEN p.sample_price IS NULL THEN NULL::numeric
            ELSE round(p.sample_price * (1::numeric + pricing.margin_pct / 100::numeric), 2)
        END AS customer_sample_price,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('min_qty', (s.slab ->> 'min_qty'::text)::integer, 'price', round(((s.slab ->> 'price'::text)::numeric) * (1::numeric + pricing.margin_pct / 100::numeric), 2)) ORDER BY ((s.slab ->> 'min_qty'::text)::integer)) AS jsonb_agg
           FROM jsonb_array_elements(p.price_slabs) s(slab)
          WHERE s.slab ? 'min_qty'::text AND s.slab ? 'price'::text), '[]'::jsonb) AS customer_price_slabs,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', v.id, 'customer_price', round(v.price * (1::numeric + pricing.margin_pct / 100::numeric), 2)) ORDER BY v.sort, v.id) AS jsonb_agg
           FROM product_variants v
          WHERE v.product_id = p.id), '[]'::jsonb) AS customer_variant_prices
   FROM products p
     JOIN companies c ON c.id = p.supplier_id
     LEFT JOIN stores shop ON shop.id = p.store_id
     CROSS JOIN LATERAL (
       SELECT CASE WHEN shop.slug = 'ecom-package' THEN 0::numeric ELSE c.margin_pct END AS margin_pct
     ) pricing
  WHERE p.status = 'approved'::text AND p.is_hidden = false AND (p.store_id IS NULL OR (p.store_id IN ( SELECT s.id FROM stores s WHERE s.storefront_open OR can_preview_store(s.id))));
