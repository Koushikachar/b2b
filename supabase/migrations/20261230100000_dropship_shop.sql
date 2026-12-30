-- Dropship (stores.slug 'dropshopping'): every Select product also sells there, with Dropship's
-- own margin and paid from the buyer's credit balance (owner request, 2026-12-29).
--
-- A Dropship product is a copy of a Select product (products.source_product_id). The copies are kept
-- in step by triggers (next migration), so prices, cart, checkout, listings and the dashboard work the
-- same way as in every other shop. This migration changes the structure only; nothing shows yet.
-- Undo: drop the new functions, triggers, table and columns; restore the previous function bodies.
set local lock_timeout = '5s';

alter table public.products add column source_product_id uuid unique references public.products (id) on delete cascade;
comment on column public.products.source_product_id is 'Dropship copy of this Select product; kept in step by internal.sync_dropship_product';
grant select (source_product_id) on public.products to anon, authenticated;

-- A copy keeps its product's SKU, so a SKU is unique among a supplier's own products only.
alter table public.products drop constraint products_supplier_sku_unique;
create unique index products_supplier_sku_unique on public.products (supplier_id, seller_sku) where source_product_id is null;

create sequence if not exists public.order_reference_seq_dropship start with 100001;
update public.stores
   set order_prefix = 'DDROPSHIP', order_sequence = 'public.order_reference_seq_dropship', min_order_value = 0, name = 'Dropship'
 where slug = 'dropshopping';

-- Copy one Select product (its row) to Dropship.
create function internal.sync_dropship_product(p_source uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare
  v_bypass text := current_setting('app.internal_guard_bypass', true);
begin
  -- The copy also follows approval fields, which internal.guard_product_approval_fields protects.
  perform set_config('app.internal_guard_bypass', 'on', true);
  insert into public.products as copy (
      store_id, source_product_id,
      supplier_id, category_id, title, description, brand, seller_sku, hsn_code, unit, price_per_unit,
      moq, stock_qty, price_slabs, negotiable, sample_available, sample_price, lead_time_days, gst_rate,
      attributes, certifications, packaging_details, warranty_return, youtube_url, youtube_id, status,
      rejection_note, submitted_at, reviewed_by, created_at, reviewed_at, seo_title, seo_description,
      seo_image_path, is_hidden, carton_units, carton_dimensions, carton_weight_kg, is_winning,
      is_hot_selling, mrp, is_out_of_stock, secondary_category_id, winning_rank, hot_rank, category_ranks
  )
  select
      d.id, p.id,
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
   where p.id = p_source
  on conflict (source_product_id) do update set
      supplier_id = excluded.supplier_id, category_id = excluded.category_id, title = excluded.title,
      description = excluded.description, brand = excluded.brand, seller_sku = excluded.seller_sku,
      hsn_code = excluded.hsn_code, unit = excluded.unit, price_per_unit = excluded.price_per_unit,
      moq = excluded.moq, stock_qty = excluded.stock_qty, price_slabs = excluded.price_slabs,
      negotiable = excluded.negotiable, sample_available = excluded.sample_available,
      sample_price = excluded.sample_price, lead_time_days = excluded.lead_time_days,
      gst_rate = excluded.gst_rate, attributes = excluded.attributes,
      certifications = excluded.certifications, packaging_details = excluded.packaging_details,
      warranty_return = excluded.warranty_return, youtube_url = excluded.youtube_url,
      youtube_id = excluded.youtube_id, status = excluded.status,
      rejection_note = excluded.rejection_note, submitted_at = excluded.submitted_at,
      reviewed_by = excluded.reviewed_by, created_at = excluded.created_at,
      reviewed_at = excluded.reviewed_at, seo_title = excluded.seo_title,
      seo_description = excluded.seo_description, seo_image_path = excluded.seo_image_path,
      is_hidden = excluded.is_hidden, carton_units = excluded.carton_units,
      carton_dimensions = excluded.carton_dimensions, carton_weight_kg = excluded.carton_weight_kg,
      is_winning = excluded.is_winning, is_hot_selling = excluded.is_hot_selling, mrp = excluded.mrp,
      is_out_of_stock = excluded.is_out_of_stock, secondary_category_id = excluded.secondary_category_id,
      winning_rank = excluded.winning_rank, hot_rank = excluded.hot_rank,
      category_ranks = excluded.category_ranks;
  -- Moved out of Select: Dropship stops selling it (kept for its past orders).
  update public.products c set is_hidden = true
   where c.source_product_id = p_source and not c.is_hidden
     and not exists (select 1 from public.products p join public.stores s on s.id = p.store_id
                      where p.id = p_source and s.slug = 'd2h-select');
  perform set_config('app.internal_guard_bypass', coalesce(v_bypass, ''), true);
end;
$$;

-- Its options, matched by SKU: an option that stays keeps its id, so Dropship carts keep their lines.
create function internal.sync_dropship_variants(p_source uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare
  v_copy uuid := (select id from public.products where source_product_id = p_source);
begin
  if v_copy is null then return; end if;
  delete from public.product_variants c where c.product_id = v_copy
     and not exists (select 1 from public.product_variants v where v.product_id = p_source and v.seller_sku = c.seller_sku);
  insert into public.product_variants as c (product_id, label, attrs, seller_sku, price, moq, stock_qty, image_index, sort)
  select v_copy, label, attrs, seller_sku, price, moq, stock_qty, image_index, sort
    from public.product_variants where product_id = p_source
  on conflict (product_id, seller_sku) do update
     set label = excluded.label, attrs = excluded.attrs, price = excluded.price, moq = excluded.moq,
         stock_qty = excluded.stock_qty, image_index = excluded.image_index, sort = excluded.sort
   where (c.label, c.attrs, c.price, c.moq, c.stock_qty, c.image_index, c.sort)
         is distinct from (excluded.label, excluded.attrs, excluded.price, excluded.moq, excluded.stock_qty, excluded.image_index, excluded.sort);
end;
$$;

-- Its photos: the same stored files, never a second upload.
create function internal.sync_dropship_images(p_source uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare
  v_copy uuid := (select id from public.products where source_product_id = p_source);
begin
  if v_copy is null or not exists (
    (select path, sort, alt from public.product_images where product_id = p_source
     except all select path, sort, alt from public.product_images where product_id = v_copy)
    union all
    (select path, sort, alt from public.product_images where product_id = v_copy
     except all select path, sort, alt from public.product_images where product_id = p_source)
  ) then return; end if;
  delete from public.product_images where product_id = v_copy;
  insert into public.product_images (product_id, path, sort, alt)
  select v_copy, path, sort, alt from public.product_images where product_id = p_source;
end;
$$;

-- One trigger function for the three tables. It runs when the whole save is finished.
create function internal.sync_dropship() returns trigger
language plpgsql security definer set search_path to '' as $$
declare
  v_product uuid;
begin
  if tg_table_name = 'products' then
    if new.source_product_id is null then
      perform internal.sync_dropship_product(new.id);
    end if;
    return null;
  end if;
  v_product := case when tg_op = 'DELETE' then old.product_id else new.product_id end;
  -- A copy's own rows, and products that have no copy, end here: no row has them as its source.
  if tg_table_name = 'product_variants' then
    perform internal.sync_dropship_variants(v_product);
  else
    perform internal.sync_dropship_images(v_product);
  end if;
  return null;
end;
$$;

-- Copies change only through the sync (a nested trigger), never directly.
create function internal.guard_dropship_copy() returns trigger
language plpgsql security definer set search_path to '' as $$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_direct boolean := pg_trigger_depth() < 2 and current_setting('app.dropship_backfill', true) is distinct from 'on';
begin
  if v_direct then
    if tg_table_name = 'products' then
      if (v_row->>'source_product_id') is not null
         or (tg_op = 'UPDATE' and to_jsonb(old)->>'source_product_id' is not null) then
        raise exception 'This Dropship product is managed in Select. Change it there';
      end if;
      -- order_items.product_id cascades: deleting the product would erase Dropship order lines.
      if tg_op = 'DELETE' and exists (
        select 1 from public.products c join public.order_items oi on oi.product_id = c.id
         where c.source_product_id = old.id
      ) then
        raise exception 'This product has Dropship orders, so it cannot be deleted. Hide it instead';
      end if;
    elsif exists (select 1 from public.products p
                   where p.id = (v_row->>'product_id')::uuid and p.source_product_id is not null) then
      raise exception 'This Dropship product is managed in Select. Change it there';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger guard_dropship_copy before insert or update or delete on public.products
  for each row execute function internal.guard_dropship_copy();
create trigger guard_dropship_copy before insert or update or delete on public.product_variants
  for each row execute function internal.guard_dropship_copy();
create trigger guard_dropship_copy before insert or update or delete on public.product_images
  for each row execute function internal.guard_dropship_copy();

revoke all on function internal.sync_dropship_product(uuid), internal.sync_dropship_variants(uuid),
  internal.sync_dropship_images(uuid), internal.sync_dropship(), internal.guard_dropship_copy() from public, anon, authenticated;

-- A product counts as ordered when its Dropship copy was ordered.
create or replace function public.ordered_product_ids(p_product_ids uuid[]) returns setof uuid
language sql stable security definer set search_path to '' as $$
  select distinct p.id
  from public.products p
  where p.id = any (p_product_ids)
    and internal.can_manage_company(p.supplier_id)
    and (exists (select 1 from public.order_items oi where oi.product_id = p.id)
      or exists (select 1 from public.products c join public.order_items oi on oi.product_id = c.id
                  where c.source_product_id = p.id))
$$;

CREATE OR REPLACE FUNCTION public.replace_product_variants(p_product_id uuid, p_variants jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_supplier uuid;
  v_product_sku text;
  v_item jsonb;
  v_idx int := 0;
  v_label text;
  v_attrs jsonb;
  v_sku text;
  v_price numeric;
  v_moq numeric;
  v_stock int;
begin
  select supplier_id into v_supplier from public.products where id = p_product_id;
  if v_supplier is null then
    raise exception 'Product not found';
  end if;

  if not internal.can_manage_company(v_supplier) then
    raise exception 'Not your product';
  end if;

  if not exists (
    select 1 from public.products
    where id = p_product_id and status in ('draft', 'rejected', 'approved')
  ) then
    raise exception 'Product is not editable in its current state';
  end if;

  select seller_sku into v_product_sku from public.products where id = p_product_id;

  if p_variants is not null and jsonb_typeof(p_variants) <> 'array' then
    raise exception 'Variants must be an array';
  end if;

  create temp table tmp_var_rows (
    sort int primary key,
    label text not null,
    attrs jsonb not null default '{}',
    sku text not null,
    price numeric not null,
    moq numeric,
    stock_qty int not null default 0
  ) on commit drop;

  for v_item in
    select jsonb_array_elements(coalesce(p_variants, '[]'::jsonb))
  loop
    v_idx := v_idx + 1;
    if v_idx > 200 then
      raise exception 'At most 200 variants are allowed';
    end if;

    v_label := v_item->>'label';
    v_attrs := coalesce(v_item->'attrs', '{}'::jsonb);
    v_sku := upper(coalesce(v_item->>'seller_sku', ''));
    v_price := (v_item->>'price')::numeric;
    v_moq := nullif(v_item->>'moq', '')::numeric;
    v_stock := coalesce((v_item->>'stock_qty')::int, 0);

    if v_label is null or length(btrim(v_label)) < 2 then
      raise exception 'Variant %s: label is required', v_idx;
    end if;
    if v_sku !~ '^[A-Z0-9_-]{3,500}$' then
      raise exception 'Variant %s: SKU must be 3-500 chars (letters, numbers, - or _)', v_idx;
    end if;
    if v_price is null or v_price <= 0 then
      raise exception 'Variant %s: price must be greater than 0', v_idx;
    end if;
    if v_moq is not null and v_moq < 1 then
      raise exception 'Variant %s: MOQ must be at least 1 when set', v_idx;
    end if;
    if v_stock < 0 then
      raise exception 'Variant %s: stock cannot be negative', v_idx;
    end if;
    if v_sku = v_product_sku then
      raise exception 'Variant %s: SKU matches the product SKU', v_idx;
    end if;
    if exists (
      select 1 from tmp_var_rows where sku = v_sku
    ) then
      raise exception 'Variant %s: duplicate SKU %L', v_idx, v_sku;
    end if;
    if exists (
      select 1 from public.products p
      where p.supplier_id = v_supplier
        and p.source_product_id is null -- a Dropship copy keeps its product's SKUs
        and p.id <> p_product_id
        and (
          p.seller_sku = v_sku
          or exists (
            select 1 from public.product_variants pv
            where pv.product_id = p.id and pv.seller_sku = v_sku
          )
        )
    ) then
      raise exception 'Variant %s: SKU %L is already used by another of your products', v_idx, v_sku;
    end if;

    insert into tmp_var_rows (sort, label, attrs, sku, price, moq, stock_qty)
    values (v_idx, v_label, v_attrs, v_sku, v_price, v_moq, v_stock);
  end loop;

  delete from public.product_variants where product_id = p_product_id;
  insert into public.product_variants (product_id, label, attrs, seller_sku, price, moq, stock_qty, sort)
  select p_product_id, label, attrs, sku, price, moq, stock_qty, sort
    from tmp_var_rows
    order by sort;
end;
$function$;

CREATE OR REPLACE FUNCTION internal.validate_product_for_approval(p_product_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_supplier uuid;
  v_title text;
  v_description text;
  v_sku text;
  v_hsn text;
  v_unit text;
  v_price numeric;
  v_moq integer;
  v_stock integer;
  v_lead integer;
  v_gst numeric;
  v_category uuid;
  v_cat_count bigint;
  v_image_count bigint;
  v_count bigint;
  v_variant record;
  v_prev_sku text := null;
  v_collision uuid;
begin
  select supplier_id into v_supplier from public.products where id = p_product_id;
  if v_supplier is null then
    raise exception 'Product not found';
  end if;

  select p.title, p.description, p.seller_sku, p.hsn_code, p.unit,
         p.price_per_unit, p.moq, p.stock_qty, p.lead_time_days, p.gst_rate,
         p.category_id
    into v_title, v_description, v_sku, v_hsn, v_unit,
         v_price, v_moq, v_stock, v_lead, v_gst,
         v_category
    from public.products p
    where p.id = p_product_id;

  if v_title is null or length(btrim(v_title)) < 10 then
    raise exception 'Product title must be at least 10 characters';
  end if;
  if v_description is null or length(btrim(v_description)) < 50 then
    raise exception 'Product description must be at least 50 characters';
  end if;
  if v_hsn is not null and v_hsn !~ '^[0-9]{4,8}$' then
    raise exception 'HSN code must be 4-8 digits';
  end if;
  if v_unit is null or v_unit not in ('pcs', 'kg', 'box', 'mtr', 'ltr', 'pack') then
    raise exception 'Invalid unit';
  end if;
  if v_price is null or v_price <= 0 then
    raise exception 'Price must be greater than 0';
  end if;
  if v_moq is null or v_moq < 1 then
    raise exception 'MOQ must be at least 1';
  end if;
  if v_stock is null or v_stock < 0 then
    raise exception 'Stock cannot be negative';
  end if;
  if v_lead is null or (v_lead < 1 or v_lead > 90) then
    raise exception 'Lead time must be between 1 and 90 days';
  end if;
  if v_gst is not null and v_gst not in (0, 3, 5, 12, 18, 28) then
    raise exception 'Invalid GST rate';
  end if;

  select count(*) into v_cat_count
    from public.categories c
    where c.id = v_category and c.is_active;
  if v_cat_count = 0 then
    raise exception 'Category is not active';
  end if;

  select count(*) into v_image_count
    from public.product_images
    where product_id = p_product_id;
  -- Package shows the partner's own photos, and a bag or roll has only one.
  if v_image_count < 3 and not (v_image_count > 0 and exists (
    select 1 from public.products p join public.stores s on s.id = p.store_id
    where p.id = p_product_id and s.slug = 'ecom-package'
  )) then
    raise exception 'At least 3 images are required before submitting';
  end if;
  if v_image_count > 20 then
    raise exception 'At most 20 images are allowed';
  end if;

  select count(*) into v_count
    from public.product_variants
    where product_id = p_product_id;
  if v_count > 200 then
    raise exception 'At most 200 variants are allowed';
  end if;

  for v_variant in
    select pv.seller_sku, pv.label, pv.price, pv.moq, pv.stock_qty
      from public.product_variants pv
      where pv.product_id = p_product_id
      order by pv.sort
  loop
    if v_variant.label is null or length(btrim(v_variant.label)) < 2 then
      raise exception 'Each variant needs a label of at least 2 characters';
    end if;
    if v_variant.seller_sku !~ '^[A-Z0-9_-]{3,500}$' then
      raise exception 'Variant SKU %L must be 3-500 chars using letters, numbers, - or _', v_variant.seller_sku;
    end if;
    if v_variant.seller_sku = v_sku then
      raise exception 'Variant SKU %L matches the product SKU', v_variant.seller_sku;
    end if;
    if v_variant.price is null or v_variant.price <= 0 then
      raise exception 'Variant price must be greater than 0';
    end if;
    if v_variant.moq is not null and v_variant.moq < 1 then
      raise exception 'Variant MOQ must be at least 1 when set';
    end if;
    if v_variant.stock_qty is null or v_variant.stock_qty < 0 then
      raise exception 'Variant stock cannot be negative';
    end if;
    if v_prev_sku is not null and v_variant.seller_sku = v_prev_sku then
      raise exception 'Duplicate variant SKU %L', v_variant.seller_sku;
    end if;
    v_prev_sku := v_variant.seller_sku;

    select 1 into v_collision
      from public.products p
      where p.supplier_id = v_supplier
        and p.source_product_id is null
        and p.id <> p_product_id
        and (
          p.seller_sku = v_variant.seller_sku
          or exists (
            select 1 from public.product_variants pv2
            where pv2.product_id = p.id and pv2.seller_sku = v_variant.seller_sku
          )
        )
      limit 1;
    if v_collision is not null then
      raise exception 'SKU %L is already used by another of your products', v_variant.seller_sku;
    end if;
  end loop;

  select 1 into v_collision
    from public.product_variants pv3
    join public.products p3 on p3.id = pv3.product_id
    where p3.supplier_id = v_supplier
      and p3.source_product_id is null
      and p3.id <> p_product_id
      and pv3.seller_sku = v_sku
    limit 1;
  if v_collision is not null then
    raise exception 'SKU %L is already used by one of your variants', v_sku;
  end if;
end;
$function$;

-- Site-wide lists show each product once, not its Dropship copy too.
create or replace view public.category_product_counts as
SELECT cat.id AS category_id,
    count(DISTINCT p.id) AS product_count
   FROM categories cat
     JOIN products p ON (p.category_id = cat.id OR p.secondary_category_id = cat.id) AND p.status = 'approved'::text AND p.is_hidden = false AND p.is_out_of_stock = false AND p.source_product_id IS NULL AND (p.store_id IS NULL OR (p.store_id IN ( SELECT s.id
           FROM stores s
          WHERE s.storefront_open)))
     JOIN storefront_suppliers supplier ON supplier.id = p.supplier_id
  WHERE cat.is_active = true
  GROUP BY cat.id;

create or replace view public.storefront_supplier_directory as
SELECT s.id,
    s.business_name,
    s.city,
    s.state,
    s.logo_path,
    s.created_at,
    count(DISTINCT p.id) AS product_count,
    COALESCE(array_agg(DISTINCT cat.name) FILTER (WHERE cat.name IS NOT NULL), '{}'::text[]) AS category_names
   FROM storefront_suppliers s
     LEFT JOIN products p ON p.supplier_id = s.id AND p.status = 'approved'::text AND p.is_hidden = false AND p.source_product_id IS NULL AND (p.store_id IS NULL OR (p.store_id IN ( SELECT s_1.id
           FROM stores s_1
          WHERE s_1.storefront_open)))
     LEFT JOIN categories cat ON cat.id = p.category_id AND cat.is_active = true
  GROUP BY s.id, s.business_name, s.city, s.state, s.logo_path, s.created_at;

create or replace view public.supplier_featured_images as
SELECT c.id AS supplier_id,
    pi.path AS image_path,
    pi.sort
   FROM companies c
     JOIN products p ON p.supplier_id = c.id AND p.status = 'approved'::text AND p.is_hidden = false AND p.source_product_id IS NULL AND (p.store_id IS NULL OR (p.store_id IN ( SELECT s.id
           FROM stores s
          WHERE s.storefront_open)))
     JOIN product_images pi ON pi.product_id = p.id
  WHERE c.kyb_status = 'verified'::text AND p.created_at = (( SELECT max(p2.created_at) AS max
           FROM products p2
          WHERE p2.supplier_id = c.id AND p2.status = 'approved'::text AND p2.is_hidden = false AND p2.source_product_id IS NULL AND (p2.store_id IS NULL OR (p2.store_id IN ( SELECT s.id
                   FROM stores s
                  WHERE s.storefront_open)))))
  ORDER BY c.id, pi.sort
 LIMIT 100;

-- Credits bought online. 1 credit = Rs 1, kept in the wallet; only the server writes here.
create table public.credit_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0 and amount <= 100000),
  status text not null default 'created' check (status in ('created', 'paid')),
  gateway_order_id text not null unique,
  gateway_payment_id text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index credit_purchases_user_idx on public.credit_purchases (user_id, created_at desc);
alter table public.credit_purchases enable row level security;
revoke all on public.credit_purchases from anon, authenticated;
grant select on public.credit_purchases to authenticated;
create policy credit_purchases_select_own on public.credit_purchases for select to authenticated
  using ((select auth.uid()) = user_id);

alter table public.wallet_transactions drop constraint wallet_transactions_reason_check;
alter table public.wallet_transactions add constraint wallet_transactions_reason_check
  check (reason in ('event_reward', 'refund', 'order_payment', 'adjustment', 'signup_bonus', 'supplier_adjustment', 'credit_purchase'));

-- Called after the payment is verified (page or webhook, in any order, any number of times): adds the credits once.
create function public.complete_credit_purchase(p_order text, p_payment text, p_amount numeric) returns numeric
language plpgsql security definer set search_path to '' as $$
declare
  v_purchase public.credit_purchases%rowtype;
begin
  select * into v_purchase from public.credit_purchases where gateway_order_id = p_order for update;
  if not found then raise exception 'Unknown credit purchase'; end if;
  if v_purchase.status = 'paid' then return v_purchase.amount; end if;
  if p_amount is distinct from v_purchase.amount then raise exception 'Credit purchase amount does not match'; end if;
  update public.credit_purchases set status = 'paid', gateway_payment_id = p_payment, paid_at = now() where id = v_purchase.id;
  perform pg_advisory_xact_lock(hashtext('wallet:' || v_purchase.user_id::text));
  insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference, request_id)
  values (v_purchase.user_id, 'credit', v_purchase.amount, 'credit_purchase', 'Credits bought online', p_payment, v_purchase.id);
  return v_purchase.amount;
end;
$$;
revoke all on function public.complete_credit_purchase(text, text, numeric) from public, anon, authenticated;
grant execute on function public.complete_credit_purchase(text, text, numeric) to service_role;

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
  -- Dropship is always paid from this balance (credits; 1 credit = Rs 1).
  if (p_use_wallet and v_store.slug <> 'ecom-package') or v_store.slug = 'dropshopping' then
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
    if v_store.slug = 'dropshopping' and v_wallet_use < v_group_subtotal - v_discount + v_group_gst then
      raise exception 'Not enough credits for this order. Buy credits and try again';
    end if;

    insert into public.orders (
      supplier_id, buyer_id, status, subtotal, discount, coupon_id, gst_amount,
      wallet_amount, item_count, delivery, buyer_note, region, store_id, payment_status, payment_confirmed_at
    )
    values (
      s, v_uid, 'new', v_group_subtotal - v_discount, v_discount, v_coupon_id, v_group_gst,
      v_wallet_use, v_group_items, p_delivery,
      nullif(trim(coalesce(p_buyer_note, '')), ''),
      p_delivery->>'state', v_store.id,
      case when v_store.slug = 'dropshopping' then 'paid' else 'not_requested' end,
      case when v_store.slug = 'dropshopping' then now() end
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
