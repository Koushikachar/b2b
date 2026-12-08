-- Select in testing: closed to customers again, visible only to the accounts
-- on its preview list (store_previewers). Preview accounts can browse, see
-- prices, add to cart and order in the closed shop; nobody else sees any of it.
-- The list is managed with the service role (not from the site).

create table if not exists public.store_previewers (
  store_id uuid not null references public.stores(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (store_id, profile_id)
);
alter table public.store_previewers enable row level security;
revoke all on public.store_previewers from anon, authenticated;

-- May the signed-in person see this (closed) store? Never true for visitors.
create or replace function public.can_preview_store(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.store_previewers sp
     where sp.store_id = p_store_id and sp.profile_id = auth.uid()
  );
$$;
revoke all on function public.can_preview_store(uuid) from public;
grant execute on function public.can_preview_store(uuid) to anon, authenticated;

drop policy if exists products_select_approved on public.products;
create policy products_select_approved on public.products for select to anon, authenticated
  using (((status = 'approved'::text) AND (is_hidden = false) AND ((store_id IS NULL) OR (store_id IN ( SELECT s.id FROM stores s WHERE (s.storefront_open OR can_preview_store(s.id)))))));

create or replace view public.storefront_prices as
SELECT p.id AS product_id,
    round(p.price_per_unit * (1::numeric + c.margin_pct / 100::numeric), 2) AS customer_price,
        CASE
            WHEN p.sample_price IS NULL THEN NULL::numeric
            ELSE round(p.sample_price * (1::numeric + c.margin_pct / 100::numeric), 2)
        END AS customer_sample_price,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('min_qty', (s.slab ->> 'min_qty'::text)::integer, 'price', round(((s.slab ->> 'price'::text)::numeric) * (1::numeric + c.margin_pct / 100::numeric), 2)) ORDER BY ((s.slab ->> 'min_qty'::text)::integer)) AS jsonb_agg
           FROM jsonb_array_elements(p.price_slabs) s(slab)
          WHERE s.slab ? 'min_qty'::text AND s.slab ? 'price'::text), '[]'::jsonb) AS customer_price_slabs,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', v.id, 'customer_price', round(v.price * (1::numeric + c.margin_pct / 100::numeric), 2)) ORDER BY v.sort, v.id) AS jsonb_agg
           FROM product_variants v
          WHERE v.product_id = p.id), '[]'::jsonb) AS customer_variant_prices
   FROM products p
     JOIN companies c ON c.id = p.supplier_id
  WHERE p.status = 'approved'::text AND p.is_hidden = false AND (p.store_id IS NULL OR (p.store_id IN ( SELECT s.id FROM stores s WHERE s.storefront_open OR can_preview_store(s.id))));

create or replace view public.category_store_product_counts as
SELECT cat.id AS category_id,
    COALESCE(p.store_id, ( SELECT s.id
           FROM stores s
          WHERE s.slug = 'd2h-core'::text)) AS store_id,
    count(DISTINCT p.id) AS product_count
   FROM categories cat
     JOIN products p ON (p.category_id = cat.id OR p.secondary_category_id = cat.id) AND p.status = 'approved'::text AND p.is_hidden = false AND (p.store_id IS NULL OR (p.store_id IN ( SELECT s.id FROM stores s WHERE s.storefront_open OR can_preview_store(s.id))))
     JOIN storefront_suppliers supplier ON supplier.id = p.supplier_id
  WHERE cat.is_active = true
  GROUP BY cat.id, (COALESCE(p.store_id, ( SELECT s.id
           FROM stores s
          WHERE s.slug = 'd2h-core'::text)));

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
    and (product.store_id is null or product.store_id in (select s.id from public.stores s where s.storefront_open or public.can_preview_store(s.id)))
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
$function$;

CREATE OR REPLACE FUNCTION public.create_orders_from_cart(p_delivery jsonb, p_buyer_note text DEFAULT NULL::text, p_idempotency_key uuid DEFAULT NULL::uuid, p_use_wallet boolean DEFAULT false, p_store_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  -- The shop being checked out (Core when not given: the old checkout form).
  v_store public.stores%rowtype;
  v_existing jsonb;
  v_orders jsonb := '[]'::jsonb;
  v_skipped integer := 0;
  -- Validated line buffers (one entry per orderable cart line).
  v_products uuid[] := '{}';
  v_variants uuid[] := '{}';
  v_quantities integer[] := '{}';
  v_prices numeric[] := '{}';
  v_titles text[] := '{}';
  v_units text[] := '{}';
  v_variant_labels text[] := '{}';
  v_suppliers uuid[] := '{}';
  v_gst_rates numeric[] := '{}';
  v_line_total numeric(12, 2);
  v_cart_total numeric(12, 2) := 0;
  rec record;
  s uuid;
  i integer;
  v_group_subtotal numeric(12, 2);
  v_group_gst_gross numeric;
  v_group_gst numeric(12, 2);
  v_group_items integer;
  v_coupon public.coupons%rowtype;
  v_coupon_id uuid;
  v_discount numeric(12, 2) := 0;
  v_order_id uuid;
  v_reference text;
  v_wallet_left numeric(12, 2) := 0;
  v_wallet_use numeric(12, 2);
begin
  if v_uid is null then
    raise exception 'You must be signed in to place an order';
  end if;
  if p_idempotency_key is null then
    raise exception 'Missing checkout request id';
  end if;

  -- Delivery snapshot validation (mirrors lib/orders/delivery.ts).
  if coalesce(p_delivery->>'fullName', '') = ''
     or coalesce(p_delivery->>'phone', '') = ''
     or coalesce(p_delivery->>'line1', '') = ''
     or coalesce(p_delivery->>'city', '') = ''
     or coalesce(p_delivery->>'state', '') = ''
     or coalesce(p_delivery->>'pincode', '') = ''
     or char_length(coalesce(p_delivery->>'fullName', '')) > 80
     or char_length(coalesce(p_delivery->>'line1', '')) > 200
     or char_length(coalesce(p_delivery->>'line2', '')) > 200
     or char_length(coalesce(p_delivery->>'city', '')) > 80
     or char_length(coalesce(p_delivery->>'state', '')) > 80
     or char_length(coalesce(p_delivery->>'instructions', '')) > 500 then
    raise exception 'Delivery address is incomplete or invalid';
  end if;
  if p_delivery->>'phone' !~ '^[6-9][0-9]{9}$' then
    raise exception 'Invalid phone number';
  end if;
  if p_delivery->>'pincode' !~ '^[1-9][0-9]{5}$' then
    raise exception 'Invalid PIN code';
  end if;

  select * into v_store from public.stores
   where id = coalesce(p_store_id, (select id from public.stores where slug = 'd2h-core'))
     and status = 'active' and (storefront_open or public.can_preview_store(id));
  if not found then
    raise exception 'This shop is not open';
  end if;

  -- Replay: a repeated request returns the orders the first attempt created.
  select r.order_ids into v_existing
  from public.order_checkout_requests r
  where r.buyer_id = v_uid and r.key = p_idempotency_key;
  if found then
    return jsonb_build_object('orders', v_existing, 'duplicate', true, 'skipped', 0);
  end if;

  -- Validate and price every line from canonical data. Lines that are no
  -- longer orderable (hidden/unapproved product, deleted variant, missing
  -- price) are skipped, exactly like the cart summary, and reported back.
  for rec in
    select
      ci.product_id,
      ci.variant_id,
      ci.quantity,
      p.title,
      p.unit,
      p.supplier_id,
      coalesce(p.gst_rate, 0) as gst_rate,
      coalesce(v.moq, p.moq) as effective_moq,
      v.label as variant_label,
      case
        when ci.variant_id is not null then
          (select (cv->>'customer_price')::numeric
             from jsonb_array_elements(sp.customer_variant_prices) cv
            where cv->>'id' = ci.variant_id::text)
        else
          least(
            sp.customer_price,
            coalesce(
              (select min((s2.slab->>'price')::numeric)
                 from jsonb_array_elements(sp.customer_price_slabs) s2(slab)
                where (s2.slab->>'min_qty')::integer <= ci.quantity),
              sp.customer_price
            )
          )
      end as unit_price
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    left join public.product_variants v
      on v.id = ci.variant_id and v.product_id = ci.product_id
    left join public.storefront_prices sp on sp.product_id = ci.product_id
    where ci.buyer_id = v_uid
      -- Only this shop's cart; each shop has its own cart and orders.
      and coalesce(p.store_id, (select id from public.stores where slug = 'd2h-core')) = v_store.id
  loop
    if rec.unit_price is null
       or (rec.variant_id is not null and rec.variant_label is null) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    if rec.quantity < 1 then
      raise exception 'Invalid quantity in your cart';
    end if;
    if rec.quantity < rec.effective_moq then
      raise exception 'Minimum order quantity not met for %', rec.title;
    end if;

    v_line_total := round(rec.unit_price * rec.quantity, 2);
    v_products := array_append(v_products, rec.product_id);
    v_variants := array_append(v_variants, rec.variant_id);
    v_quantities := array_append(v_quantities, rec.quantity);
    v_prices := array_append(v_prices, rec.unit_price);
    v_titles := array_append(v_titles, rec.title);
    v_units := array_append(v_units, rec.unit);
    v_variant_labels := array_append(v_variant_labels, rec.variant_label);
    v_suppliers := array_append(v_suppliers, rec.supplier_id);
    v_gst_rates := array_append(v_gst_rates, rec.gst_rate);
    v_cart_total := v_cart_total + v_line_total;
  end loop;

  if array_length(v_products, 1) is null then
    raise exception 'Your cart has no orderable items';
  end if;
  -- The shop's minimum (stores.min_order_value, shown by the cart too).
  if v_cart_total < v_store.min_order_value then
    raise exception 'The minimum order value is Rs %', to_char(v_store.min_order_value, 'FM99,99,99,990');
  end if;

  -- Optional Direct2Hub wallet credit. Serialise per user so two checkouts
  -- can never spend the same balance.
  if p_use_wallet then
    perform pg_advisory_xact_lock(hashtext('wallet:' || v_uid::text));
    v_wallet_left := greatest(internal.wallet_balance(v_uid), 0);
  end if;

  -- One order per supplier, all inside this single transaction.
  for s in
    select distinct sup from unnest(v_suppliers) sup order by sup
  loop
    v_group_subtotal := 0;
    v_group_gst_gross := 0;
    v_group_items := 0;
    for i in 1 .. array_length(v_products, 1) loop
      if v_suppliers[i] = s then
        v_group_subtotal := v_group_subtotal + round(v_prices[i] * v_quantities[i], 2);
        v_group_gst_gross := v_group_gst_gross
          + round(v_prices[i] * v_quantities[i], 2) * v_gst_rates[i] / 100;
        v_group_items := v_group_items + v_quantities[i];
      end if;
    end loop;

    -- Coupon for this supplier, revalidated server-side at checkout time.
    v_coupon_id := null;
    v_discount := 0;
    select c.* into v_coupon
    from public.cart_coupons cc
    join public.coupons c on c.supplier_id = cc.supplier_id and c.code = cc.code
    where cc.buyer_id = v_uid and cc.supplier_id = s;
    if found
       and v_coupon.is_active
       and (v_coupon.expires_at is null or v_coupon.expires_at > now())
       and (v_coupon.usage_limit is null or v_coupon.used_count < v_coupon.usage_limit)
       and v_group_subtotal >= v_coupon.min_order_value then
      if v_coupon.type = 'percent' then
        v_discount := round(v_group_subtotal * v_coupon.percent_value / 100);
        if v_coupon.max_discount is not null then
          v_discount := least(v_discount, v_coupon.max_discount);
        end if;
      elsif v_coupon.type = 'flat' then
        v_discount := least(greatest(coalesce(v_coupon.flat_value, 0), 0), v_group_subtotal);
      end if;
      -- Other coupon types (freebie / free shipping / buy-x-get-y / loyalty)
      -- fulfil at checkout in a later phase and carry no priced discount.
      v_discount := greatest(v_discount, 0);
      v_coupon_id := v_coupon.id;
    end if;

    -- GST is due on what is paid: scale by (subtotal - discount) / subtotal.
    -- Same rule as gstForLines(lines, total / subtotal) in lib/buyer/cart.ts.
    v_group_gst := case
      when v_group_subtotal > 0
        then round(v_group_gst_gross * (v_group_subtotal - v_discount) / v_group_subtotal, 2)
      else 0
    end;

    v_wallet_use := least(v_wallet_left, v_group_subtotal - v_discount + v_group_gst);
    v_wallet_left := v_wallet_left - v_wallet_use;

    insert into public.orders (
      supplier_id, buyer_id, status, subtotal, discount, coupon_id, gst_amount,
      wallet_amount, item_count, delivery, buyer_note, region, store_id
    )
    values (
      s, v_uid, 'new', v_group_subtotal - v_discount, v_discount, v_coupon_id, v_group_gst,
      v_wallet_use, v_group_items, p_delivery,
      nullif(trim(coalesce(p_buyer_note, '')), ''),
      p_delivery->>'state', v_store.id
    )
    returning id, reference into v_order_id, v_reference;

    if v_wallet_use > 0 then
      insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
      values (v_uid, 'debit', v_wallet_use, 'order_payment', 'Used on order ' || v_reference, v_reference);
    end if;

    for i in 1 .. array_length(v_products, 1) loop
      if v_suppliers[i] = s then
        insert into public.order_items (
          order_id, product_id, variant_id, quantity, unit_price,
          title, variant_label, unit, gst_rate
        )
        values (
          v_order_id, v_products[i], v_variants[i], v_quantities[i], v_prices[i],
          v_titles[i], v_variant_labels[i], v_units[i], v_gst_rates[i]
        );
      end if;
    end loop;

    if v_coupon_id is not null and v_discount > 0 then
      update public.coupons
      set used_count = used_count + 1
      where id = v_coupon_id;
    end if;

    insert into public.order_events (order_id, event, actor_id, data)
    values (
      v_order_id,
      'order_created',
      v_uid,
      jsonb_build_object(
        'subtotal', v_group_subtotal - v_discount,
        'discount', v_discount,
        'gst_amount', v_group_gst,
        'wallet_amount', v_wallet_use,
        'item_count', v_group_items
      )
    );

    -- Clear exactly the ordered lines for this supplier (unavailable lines
    -- stay in the cart so the buyer can see what did not go through).
    for i in 1 .. array_length(v_products, 1) loop
      if v_suppliers[i] = s then
        delete from public.cart_items
        where buyer_id = v_uid
          and product_id = v_products[i]
          and variant_id is not distinct from v_variants[i];
      end if;
    end loop;
    delete from public.cart_coupons where buyer_id = v_uid and supplier_id = s;

    v_orders := v_orders || jsonb_build_array(jsonb_build_object(
      'order_id', v_order_id,
      'supplier_id', s,
      'subtotal', v_group_subtotal - v_discount,
      'gst_amount', v_group_gst,
      'item_count', v_group_items
    ));
  end loop;

  insert into public.order_checkout_requests (buyer_id, key, order_ids)
  values (v_uid, p_idempotency_key, v_orders);

  return jsonb_build_object('orders', v_orders, 'duplicate', false, 'skipped', v_skipped);
end;
$function$;

update public.stores set storefront_open = false where slug = 'd2h-select';
