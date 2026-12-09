-- Better product search (owner's request, 2026-12-09).
-- Before: whole words in the title only, every word required, sorted newest:
-- "b" found 1 product, "bot" and typos like "botle" found none.
-- Now: exact words, word starts, partial words, the description and typos all
-- count; results are ranked by best match; with no match at all the shopper
-- gets similar products (flagged "similar" so the page can say so).

-- Search words: lower-case letters/digits only (so they are safe inside a
-- regular expression), at most 8; one-letter words are dropped when the search
-- has longer ones ("o'brien" -> "brien").
create or replace function public.search_words(p_query text)
returns text[]
language sql
immutable
parallel safe
set search_path = ''
as $$
  with raw as (
    select array(
      select w from unnest(regexp_split_to_array(lower(left(coalesce(p_query, ''), 200)), '[^[:alnum:]]+')) w
      where w <> ''
      limit 8
    ) as words
  )
  select case
    when exists (select 1 from unnest(raw.words) w where length(w) > 1)
      then array(select w from unnest(raw.words) w where length(w) > 1)
    else raw.words
  end
  from raw;
$$;

grant execute on function public.search_words(text) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_storefront_products(p_query text DEFAULT NULL::text, p_category_slug text DEFAULT NULL::text, p_sort text DEFAULT NULL::text, p_min_price numeric DEFAULT NULL::numeric, p_max_price numeric DEFAULT NULL::numeric, p_min_moq integer DEFAULT NULL::integer, p_max_moq integer DEFAULT NULL::integer, p_in_stock boolean DEFAULT false, p_negotiable boolean DEFAULT false, p_sample_available boolean DEFAULT false, p_candidate_ids uuid[] DEFAULT NULL::uuid[], p_cursor jsonb DEFAULT NULL::jsonb, p_limit integer DEFAULT 24, p_store_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
with input as (
  select
    nullif(btrim(coalesce(p_query, '')), '') as query,
    nullif(btrim(coalesce(p_category_slug, '')), '') as category_slug,
    case
      when p_sort = 'relevance' and (p_candidate_ids is not null or nullif(btrim(coalesce(p_query, '')), '') is not null) then 'relevance'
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
    p_store_id as store_id,
    public.search_words(p_query) as words
),
category_scope as (
  select category.id
  from public.categories category
  cross join input
  where category.is_active = true
    and input.category_slug is not null
    and category.slug = input.category_slug
),
base as materialized (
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
    supplier.logo_path,    coalesce(search.score, 0) as search_score,
    case input.sort
      when 'price_asc' then price.customer_price
      when 'price_desc' then price.customer_price
      when 'moq_asc' then product.moq::numeric      when 'relevance' then array_position(p_candidate_ids, product.id)::numeric
      else extract(epoch from product.created_at)
    end as base_sort_value
  from public.products product
  join public.storefront_suppliers supplier on supplier.id = product.supplier_id
  join public.storefront_prices price on price.product_id = product.id  cross join input
  left join lateral (
    select case when sum(word.points) > 0 then
             sum(word.points) + case when strpos(lower(product.title), lower(input.query)) > 0 then 3 else 0 end
           else 0 end as score
    from (
      select case
               when lower(product.title) ~ ('\m' || w || '\M') then 4
               when lower(product.title) ~ ('\m' || w) then 3
               when length(w) >= 3 and strpos(lower(product.title), w) > 0 then 2
               when length(w) >= 2 and lower(coalesce(product.description, '')) ~ ('\m' || w) then 1
               when length(w) >= 4 and extensions.word_similarity(w, lower(product.title)) >= 0.5 then 1.5
               else 0
             end as points
      from unnest(input.words) w
    ) word
  ) search on input.query is not null
  where product.status = 'approved'
    and product.is_hidden = false
    and (product.store_id is null or product.store_id in (select s.id from public.stores s where s.storefront_open or public.can_preview_store(s.id)))
    and (input.store_id is null or product.store_id = input.store_id)and (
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
    and (not p_negotiable or product.negotiable)    and (not p_sample_available or product.sample_available)
),
search_mode as (
  select input.query is not null
    and not exists (select 1 from base where base.search_score > 0) as is_similar
  from input
),
-- Closeness of the whole search to the title; only worked out when nothing
-- matched (it is the slow part, and only needed for "similar products").
near as (
  select base.*,
    case when search_mode.is_similar
      then extensions.word_similarity(lower(input.query), lower(base.title))
      else 0 end as similar_score
  from base
  cross join input
  cross join search_mode
),
filtered as materialized (
  select near.*,
    case
      -- Best match for text: highest score first, newest first among equals
      -- (ascending, like the other "relevance" ordering).
      when input.sort = 'relevance' and p_candidate_ids is null then
        -((case when search_mode.is_similar then round((near.similar_score * 100)::numeric, 2) else near.search_score end)
          * 10000000000 + extract(epoch from near.created_at))
      else near.base_sort_value
    end as sort_value
  from near
  cross join input
  cross join search_mode
  where input.query is null
    or (not search_mode.is_similar and near.search_score > 0)
    or (search_mode.is_similar and near.similar_score >= 0.3)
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
          ),          'images', coalesce((
            select jsonb_build_array(jsonb_build_object('path', image.path, 'sort', image.sort))
            from public.product_images image
            where image.product_id = page.id
            order by image.sort, image.id
            limit 1
          ), '[]'::jsonb),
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
  ),  'total', (select total from meta),
  'similar', (select is_similar from search_mode)
);
$function$;

-- The search bar's suggestions use this same function (first 6 results).
