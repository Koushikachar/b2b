-- D2H Select gets its own supplier dashboard (products only) while its shop
-- is not open yet (owner request, 2026-12-08). Products of a store that is
-- not open to customers are hidden from every customer page: home, search,
-- categories, product pages, image search, prices and so checkout, supplier
-- directory and counts. Suppliers still see their own products. Open a store
-- later with: update public.stores set storefront_open = true where slug = '...';

alter table public.stores add column if not exists storefront_open boolean not null default false;
update public.stores set storefront_open = true where slug = 'd2h-core';

drop policy if exists products_select_approved on public.products;
create policy products_select_approved on public.products for select to anon, authenticated
  using (status = 'approved' and is_hidden = false and (products.store_id is null or products.store_id in (select s.id from public.stores s where s.storefront_open)));

create or replace view public.storefront_prices as
SELECT p.id AS product_id,
    round((p.price_per_unit * ((1)::numeric + (c.margin_pct / (100)::numeric))), 2) AS customer_price,
        CASE
            WHEN (p.sample_price IS NULL) THEN NULL::numeric
            ELSE round((p.sample_price * ((1)::numeric + (c.margin_pct / (100)::numeric))), 2)
        END AS customer_sample_price,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('min_qty', ((s.slab ->> 'min_qty'::text))::integer, 'price', round((((s.slab ->> 'price'::text))::numeric * ((1)::numeric + (c.margin_pct / (100)::numeric))), 2)) ORDER BY ((s.slab ->> 'min_qty'::text))::integer) AS jsonb_agg
           FROM jsonb_array_elements(p.price_slabs) s(slab)
          WHERE ((s.slab ? 'min_qty'::text) AND (s.slab ? 'price'::text))), '[]'::jsonb) AS customer_price_slabs,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', v.id, 'customer_price', round((v.price * ((1)::numeric + (c.margin_pct / (100)::numeric))), 2)) ORDER BY v.sort, v.id) AS jsonb_agg
           FROM product_variants v
          WHERE (v.product_id = p.id)), '[]'::jsonb) AS customer_variant_prices
   FROM (products p
     JOIN companies c ON ((c.id = p.supplier_id)))
  WHERE ((p.status = 'approved'::text) AND (p.is_hidden = false) AND (p.store_id is null or p.store_id in (select s.id from public.stores s where s.storefront_open)));

create or replace view public.category_product_counts as
SELECT cat.id AS category_id,
    count(DISTINCT p.id) AS product_count
   FROM ((categories cat
     JOIN products p ON ((((p.category_id = cat.id) OR (p.secondary_category_id = cat.id)) AND (p.status = 'approved'::text) AND (p.is_hidden = false) AND (p.store_id is null or p.store_id in (select s.id from public.stores s where s.storefront_open)))))
     JOIN storefront_suppliers supplier ON ((supplier.id = p.supplier_id)))
  WHERE (cat.is_active = true)
  GROUP BY cat.id;

create or replace view public.storefront_supplier_directory as
SELECT s.id,
    s.business_name,
    s.city,
    s.state,
    s.logo_path,
    s.created_at,
    count(DISTINCT p.id) AS product_count,
    COALESCE(array_agg(DISTINCT cat.name) FILTER (WHERE (cat.name IS NOT NULL)), '{}'::text[]) AS category_names
   FROM ((storefront_suppliers s
     LEFT JOIN products p ON (((p.supplier_id = s.id) AND (p.status = 'approved'::text) AND (p.is_hidden = false) AND (p.store_id is null or p.store_id in (select s.id from public.stores s where s.storefront_open)))))
     LEFT JOIN categories cat ON (((cat.id = p.category_id) AND (cat.is_active = true))))
  GROUP BY s.id, s.business_name, s.city, s.state, s.logo_path, s.created_at;

create or replace view public.supplier_featured_images as
SELECT c.id AS supplier_id,
    pi.path AS image_path,
    pi.sort
   FROM ((companies c
     JOIN products p ON (((p.supplier_id = c.id) AND (p.status = 'approved'::text) AND (p.is_hidden = false) AND (p.store_id is null or p.store_id in (select s.id from public.stores s where s.storefront_open)))))
     JOIN product_images pi ON ((pi.product_id = p.id)))
  WHERE ((c.kyb_status = 'verified'::text) AND (p.created_at = ( SELECT max(p2.created_at) AS max
           FROM products p2
          WHERE ((p2.supplier_id = c.id) AND (p2.status = 'approved'::text) AND (p2.is_hidden = false) AND (p2.store_id is null or p2.store_id in (select s.id from public.stores s where s.storefront_open))))))
  ORDER BY c.id, pi.sort
 LIMIT 100;

CREATE OR REPLACE FUNCTION public.list_storefront_products(p_query text DEFAULT NULL::text, p_category_slug text DEFAULT NULL::text, p_sort text DEFAULT NULL::text, p_min_price numeric DEFAULT NULL::numeric, p_max_price numeric DEFAULT NULL::numeric, p_min_moq integer DEFAULT NULL::integer, p_max_moq integer DEFAULT NULL::integer, p_in_stock boolean DEFAULT false, p_negotiable boolean DEFAULT false, p_sample_available boolean DEFAULT false, p_candidate_ids uuid[] DEFAULT NULL::uuid[], p_cursor jsonb DEFAULT NULL::jsonb, p_limit integer DEFAULT 24, p_store_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
as $$
with input as (
  select
    nullif(btrim(coalesce(p_query, '')), '') as query,
    nullif(btrim(coalesce(p_category_slug, '')), '') as category_slug,
    case
      when p_sort = 'relevance' and p_candidate_ids is not null then 'relevance'
      when p_sort in ('newest', 'price_asc', 'price_desc', 'moq_asc') then p_sort
      else 'newest'
    end as sort,
    least(greatest(coalesce(p_limit, 24), 1), 60) as page_size,
    case
      when jsonb_typeof(p_cursor) = 'object'
        and jsonb_typeof(p_cursor -> 'value') = 'number'
        and (p_cursor ->> 'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then p_cursor
      else null
    end as cursor,
    p_store_id as store_id
),
category_scope as (
  select category.id
  from public.categories category
  cross join input
  where category.is_active = true
    and input.category_slug is not null
    and category.slug = input.category_slug
),
filtered as materialized (
  select
    product.id,
    product.title,
    product.unit,
    product.moq,
    product.negotiable,
    product.created_at,
    price.customer_price,
    supplier.business_name,
    supplier.city,
    supplier.state,
    supplier.logo_path,
    (
      select jsonb_build_object('path', image.path, 'sort', image.sort)
      from public.product_images image
      where image.product_id = product.id
      order by image.sort, image.id
      limit 1
    ) as cover,
    case input.sort
      when 'price_asc' then price.customer_price
      when 'price_desc' then price.customer_price
      when 'moq_asc' then product.moq::numeric
      when 'relevance' then array_position(p_candidate_ids, product.id)::numeric
      else extract(epoch from product.created_at)
    end as sort_value
  from public.products product
  join public.storefront_suppliers supplier on supplier.id = product.supplier_id
  join public.storefront_prices price on price.product_id = product.id
  cross join input
  where product.status = 'approved'
    and product.is_hidden = false
    and (product.store_id is null or product.store_id in (select s.id from public.stores s where s.storefront_open))
    and (input.store_id is null or product.store_id = input.store_id)
    and (
      input.query is null
      or to_tsvector('english', product.title)
        @@ websearch_to_tsquery('english', input.query)
    )
    and (
      input.category_slug is null
      or exists (
        select 1 from category_scope scope
        where scope.id in (product.category_id, product.secondary_category_id)
      )
    )
    and (
      p_candidate_ids is null
      or (
        cardinality(p_candidate_ids) <= 60
        and product.id = any(p_candidate_ids)
      )
    )
    and (p_min_price is null or price.customer_price >= p_min_price)
    and (p_max_price is null or price.customer_price <= p_max_price)
    and (p_min_moq is null or product.moq >= p_min_moq)
    and (p_max_moq is null or product.moq <= p_max_moq)
    and (not p_in_stock or product.stock_qty > 0)
    and (not p_negotiable or product.negotiable)
    and (not p_sample_available or product.sample_available)
),
ordered as (
  select filtered.*, input.sort as effective_sort
  from filtered
  cross join input
  where
    input.cursor is null
    or (
      input.sort in ('newest', 'price_desc')
      and (filtered.sort_value, filtered.id) < (
        (input.cursor ->> 'value')::numeric,
        (input.cursor ->> 'id')::uuid
      )
    )
    or (
      input.sort in ('price_asc', 'moq_asc', 'relevance')
      and (filtered.sort_value, filtered.id) > (
        (input.cursor ->> 'value')::numeric,
        (input.cursor ->> 'id')::uuid
      )
    )
  order by
    case
      when input.sort in ('newest', 'price_desc') then filtered.sort_value
    end desc nulls last,
    case
      when input.sort in ('price_asc', 'moq_asc', 'relevance') then filtered.sort_value
    end asc nulls last,
    case
      when input.sort in ('newest', 'price_desc') then filtered.id
    end desc,
    case
      when input.sort in ('price_asc', 'moq_asc', 'relevance') then filtered.id
    end asc
  limit (select page_size + 1 from input)
),
ranked as (
  select
    ordered.*,
    row_number() over (
      order by
        case
          when ordered.effective_sort in ('newest', 'price_desc') then ordered.sort_value
        end desc nulls last,
        case
          when ordered.effective_sort in ('price_asc', 'moq_asc', 'relevance') then ordered.sort_value
        end asc nulls last,
        case
          when ordered.effective_sort in ('newest', 'price_desc') then ordered.id
        end desc,
        case
          when ordered.effective_sort in ('price_asc', 'moq_asc', 'relevance') then ordered.id
        end asc
    ) as position
  from ordered
),
page as (
  select ranked.*
  from ranked
  order by ranked.position
  limit (select page_size from input)
),
meta as (
  select
    (select count(*) from filtered)::bigint as total,
    (select count(*) from ranked) > (select page_size from input) as has_more
)
select jsonb_build_object(
  'items', coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', page.id,
          'title', page.title,
          'unit', page.unit,
          'moq', page.moq,
          'negotiable', page.negotiable,
          'pricing', jsonb_build_object(
            'customer_price', page.customer_price
          ),
          'images', case
            when page.cover is null then '[]'::jsonb
            else jsonb_build_array(page.cover)
          end,
          'supplier', jsonb_build_object(
            'business_name', page.business_name,
            'city', page.city,
            'state', page.state,
            'logo_path', page.logo_path
          )
        )
        order by page.position
      )
      from page
    ),
    '[]'::jsonb
  ),
  'nextCursor', (
    select case
      when meta.has_more then jsonb_build_object(
        'value', page.sort_value,
        'id', page.id
      )
      else null
    end
    from page
    cross join meta
    order by page.position desc
    limit 1
  ),
  'total', (select total from meta)
);
$$;

CREATE OR REPLACE FUNCTION public.match_product_images(p_query_embedding extensions.vector, p_match_threshold double precision DEFAULT 0.55, p_match_count integer DEFAULT 60, p_model text DEFAULT 'Xenova/clip-vit-base-patch32'::text)
 RETURNS TABLE(product_image_id uuid, product_id uuid, similarity double precision)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
as $$
  select
    e.product_image_id,
    e.product_id,
    (1 - (e.embedding OPERATOR(extensions.<=>) p_query_embedding))::double precision as similarity
  from public.product_image_embeddings e
  join public.products p on p.id = e.product_id
  where e.model = p_model
    -- Mirrors products_select_approved: only approved, non-hidden products are
    -- storefront-visible, so a draft, rejected or hidden listing can never
    -- surface through image search.
    and p.status = 'approved'
    and p.is_hidden = false
    and (p.store_id is null or p.store_id in (select s.id from public.stores s where s.storefront_open))
    and (1 - (e.embedding OPERATOR(extensions.<=>) p_query_embedding)) >= p_match_threshold
  order by e.embedding OPERATOR(extensions.<=>) p_query_embedding asc
  limit greatest(least(coalesce(p_match_count, 60), 200), 1)
$$;
