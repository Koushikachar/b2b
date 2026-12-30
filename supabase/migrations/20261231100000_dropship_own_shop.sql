-- Dropship is a shop of its own (owner request, 2026-12-30).
--  * A Dropship product can be edited in Dropship; Select never changes. products.own_fields lists what
--    Dropship changed: those fields stay, all others keep following Select (stock and new products too).
--  * Dropship credits are a balance of their own (wallet_transactions.account = 'credits'), starting at 0.
--    The Direct2Hub wallet pays for Core and Select only.
--  * One credit purchase is 500 to 10,000.
-- Undo: restore the previous function bodies, then drop own_fields and account.
set local lock_timeout = '5s';

alter table public.products add column own_fields text[] not null default '{}';
comment on column public.products.own_fields is 'Dropship copy: fields changed in Dropship, no longer taken from Select';

create or replace function internal.sync_dropship_product(p_source uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare
  v_bypass text := current_setting('app.internal_guard_bypass', true);
begin
  -- The copy also follows approval fields, which internal.guard_product_approval_fields protects.
  perform set_config('app.internal_guard_bypass', 'on', true);
  insert into public.products as c (
      store_id, source_product_id, supplier_id,
      category_id, title, description, brand, seller_sku, hsn_code, unit, price_per_unit, moq, stock_qty,
      price_slabs, negotiable, sample_available, sample_price, lead_time_days, gst_rate, attributes,
      certifications, packaging_details, warranty_return, youtube_url, youtube_id, status, rejection_note,
      submitted_at, reviewed_by, created_at, reviewed_at, seo_title, seo_description, seo_image_path,
      is_hidden, carton_units, carton_dimensions, carton_weight_kg, is_winning, is_hot_selling, mrp,
      is_out_of_stock, secondary_category_id, winning_rank, hot_rank, category_ranks
  )
  select
      d.id, p.id, p.supplier_id,
      p.category_id, p.title, p.description, p.brand, p.seller_sku, p.hsn_code, p.unit, p.price_per_unit,
      p.moq, p.stock_qty, p.price_slabs, p.negotiable, p.sample_available, p.sample_price,
      p.lead_time_days, p.gst_rate, p.attributes, p.certifications, p.packaging_details,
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
      category_id = case when 'category_id' = any (c.own_fields) then c.category_id else excluded.category_id end,
      title = case when 'title' = any (c.own_fields) then c.title else excluded.title end,
      description = case when 'description' = any (c.own_fields) then c.description else excluded.description end,
      brand = case when 'brand' = any (c.own_fields) then c.brand else excluded.brand end,
      seller_sku = case when 'seller_sku' = any (c.own_fields) then c.seller_sku else excluded.seller_sku end,
      hsn_code = case when 'hsn_code' = any (c.own_fields) then c.hsn_code else excluded.hsn_code end,
      unit = case when 'unit' = any (c.own_fields) then c.unit else excluded.unit end,
      price_per_unit = case when 'price_per_unit' = any (c.own_fields) then c.price_per_unit else excluded.price_per_unit end,
      moq = case when 'moq' = any (c.own_fields) then c.moq else excluded.moq end,
      stock_qty = case when 'stock_qty' = any (c.own_fields) then c.stock_qty else excluded.stock_qty end,
      price_slabs = case when 'price_slabs' = any (c.own_fields) then c.price_slabs else excluded.price_slabs end,
      negotiable = case when 'negotiable' = any (c.own_fields) then c.negotiable else excluded.negotiable end,
      sample_available = case when 'sample_available' = any (c.own_fields) then c.sample_available else excluded.sample_available end,
      sample_price = case when 'sample_price' = any (c.own_fields) then c.sample_price else excluded.sample_price end,
      lead_time_days = case when 'lead_time_days' = any (c.own_fields) then c.lead_time_days else excluded.lead_time_days end,
      gst_rate = case when 'gst_rate' = any (c.own_fields) then c.gst_rate else excluded.gst_rate end,
      attributes = case when 'attributes' = any (c.own_fields) then c.attributes else excluded.attributes end,
      certifications = case when 'certifications' = any (c.own_fields) then c.certifications else excluded.certifications end,
      packaging_details = case when 'packaging_details' = any (c.own_fields) then c.packaging_details else excluded.packaging_details end,
      warranty_return = case when 'warranty_return' = any (c.own_fields) then c.warranty_return else excluded.warranty_return end,
      youtube_url = case when 'youtube_url' = any (c.own_fields) then c.youtube_url else excluded.youtube_url end,
      youtube_id = case when 'youtube_id' = any (c.own_fields) then c.youtube_id else excluded.youtube_id end,
      status = case when 'status' = any (c.own_fields) then c.status else excluded.status end,
      rejection_note = case when 'rejection_note' = any (c.own_fields) then c.rejection_note else excluded.rejection_note end,
      submitted_at = case when 'submitted_at' = any (c.own_fields) then c.submitted_at else excluded.submitted_at end,
      reviewed_by = case when 'reviewed_by' = any (c.own_fields) then c.reviewed_by else excluded.reviewed_by end,
      created_at = case when 'created_at' = any (c.own_fields) then c.created_at else excluded.created_at end,
      reviewed_at = case when 'reviewed_at' = any (c.own_fields) then c.reviewed_at else excluded.reviewed_at end,
      seo_title = case when 'seo_title' = any (c.own_fields) then c.seo_title else excluded.seo_title end,
      seo_description = case when 'seo_description' = any (c.own_fields) then c.seo_description else excluded.seo_description end,
      seo_image_path = case when 'seo_image_path' = any (c.own_fields) then c.seo_image_path else excluded.seo_image_path end,
      is_hidden = case when 'is_hidden' = any (c.own_fields) then c.is_hidden else excluded.is_hidden end,
      carton_units = case when 'carton_units' = any (c.own_fields) then c.carton_units else excluded.carton_units end,
      carton_dimensions = case when 'carton_dimensions' = any (c.own_fields) then c.carton_dimensions else excluded.carton_dimensions end,
      carton_weight_kg = case when 'carton_weight_kg' = any (c.own_fields) then c.carton_weight_kg else excluded.carton_weight_kg end,
      is_winning = case when 'is_winning' = any (c.own_fields) then c.is_winning else excluded.is_winning end,
      is_hot_selling = case when 'is_hot_selling' = any (c.own_fields) then c.is_hot_selling else excluded.is_hot_selling end,
      mrp = case when 'mrp' = any (c.own_fields) then c.mrp else excluded.mrp end,
      is_out_of_stock = case when 'is_out_of_stock' = any (c.own_fields) then c.is_out_of_stock else excluded.is_out_of_stock end,
      secondary_category_id = case when 'secondary_category_id' = any (c.own_fields) then c.secondary_category_id else excluded.secondary_category_id end,
      winning_rank = case when 'winning_rank' = any (c.own_fields) then c.winning_rank else excluded.winning_rank end,
      hot_rank = case when 'hot_rank' = any (c.own_fields) then c.hot_rank else excluded.hot_rank end,
      category_ranks = case when 'category_ranks' = any (c.own_fields) then c.category_ranks else excluded.category_ranks end;
  -- Moved out of Select: Dropship stops selling it (kept for its past orders).
  update public.products c set is_hidden = true
   where c.source_product_id = p_source and not c.is_hidden
     and not exists (select 1 from public.products p join public.stores s on s.id = p.store_id
                      where p.id = p_source and s.slug = 'd2h-select');
  perform set_config('app.internal_guard_bypass', coalesce(v_bypass, ''), true);
end;
$$;

-- Options, matched by SKU. Own options stay as they are; only their stock follows the shared shelf.
create or replace function internal.sync_dropship_variants(p_source uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare
  v_copy uuid;
  v_own boolean;
begin
  select id, 'variants' = any (own_fields) into v_copy, v_own from public.products where source_product_id = p_source;
  if v_copy is null then return; end if;
  if v_own then
    update public.product_variants c set stock_qty = v.stock_qty
      from public.product_variants v
     where c.product_id = v_copy and v.product_id = p_source and v.seller_sku = c.seller_sku and c.stock_qty <> v.stock_qty;
    return;
  end if;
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

create or replace function internal.sync_dropship_images(p_source uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare
  v_copy uuid;
begin
  select id into v_copy from public.products where source_product_id = p_source and not ('images' = any (own_fields));
  if v_copy is null or not internal.dropship_images_differ(p_source, v_copy) then return; end if;
  delete from public.product_images where product_id = v_copy;
  insert into public.product_images (product_id, path, sort, alt)
  select v_copy, path, sort, alt from public.product_images where product_id = p_source;
end;
$$;

create function internal.dropship_images_differ(p_source uuid, p_copy uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (
    (select path, sort, alt from public.product_images where product_id = p_source
     except all select path, sort, alt from public.product_images where product_id = p_copy)
    union all
    (select path, sort, alt from public.product_images where product_id = p_copy
     except all select path, sort, alt from public.product_images where product_id = p_source));
$$;

-- Stock is left out: it is the same shelf, so it never makes the options Dropship's own.
create function internal.dropship_variants_differ(p_source uuid, p_copy uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (
    (select label, attrs, seller_sku, price, moq from public.product_variants where product_id = p_source
     except all select label, attrs, seller_sku, price, moq from public.product_variants where product_id = p_copy)
    union all
    (select label, attrs, seller_sku, price, moq from public.product_variants where product_id = p_copy
     except all select label, attrs, seller_sku, price, moq from public.product_variants where product_id = p_source));
$$;

-- Runs when the whole save is finished, for the three tables.
create or replace function internal.sync_dropship() returns trigger
language plpgsql security definer set search_path to '' as $$
declare
  v_product uuid;
  v_source uuid;
  v_field text;
  v_own boolean;
begin
  if tg_table_name = 'products' then
    if new.source_product_id is null then
      perform internal.sync_dropship_product(new.id);
    end if;
    return null;
  end if;
  v_product := case when tg_op = 'DELETE' then old.product_id else new.product_id end;
  select source_product_id into v_source from public.products where id = v_product;
  if v_source is not null then
    -- Changed in Dropship (or by the sync, which leaves no difference): remember whose it is.
    if tg_table_name = 'product_variants' then
      v_field := 'variants';
      v_own := internal.dropship_variants_differ(v_source, v_product);
    else
      v_field := 'images';
      v_own := internal.dropship_images_differ(v_source, v_product);
    end if;
    update public.products
       set own_fields = case when v_own then array_append(own_fields, v_field) else array_remove(own_fields, v_field) end
     where id = v_product and (v_field = any (own_fields)) <> v_own;
  elsif tg_table_name = 'product_variants' then
    perform internal.sync_dropship_variants(v_product);
  else
    perform internal.sync_dropship_images(v_product);
  end if;
  return null;
end;
$$;

-- Direct changes (the sync is a nested trigger and passes): notes what Dropship changed itself.
create or replace function internal.guard_dropship_copy() returns trigger
language plpgsql security definer set search_path to '' as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_source jsonb;
  v_field text;
begin
  if pg_trigger_depth() >= 2 or current_setting('app.dropship_backfill', true) is not distinct from 'on' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'INSERT' then
    if new.source_product_id is not null then raise exception 'Dropship copies are made by the database only'; end if;
    new.own_fields := '{}';
    return new;
  end if;
  if tg_op = 'DELETE' then
    -- Its photos are Select's files, and it would come back with the next change in Select.
    if old.source_product_id is not null then
      raise exception 'This product comes from Select, so it cannot be deleted here. Hide it instead';
    end if;
    -- order_items.product_id cascades: deleting the product would erase Dropship order lines.
    if exists (select 1 from public.products c join public.order_items oi on oi.product_id = c.id where c.source_product_id = old.id) then
      raise exception 'This product has Dropship orders, so it cannot be deleted. Hide it instead';
    end if;
    return old;
  end if;
  new.own_fields := old.own_fields;
  if new.source_product_id is distinct from old.source_product_id then
    raise exception 'Dropship copies are made by the database only';
  end if;
  if old.source_product_id is null then return new; end if;
  if new.store_id is distinct from old.store_id then raise exception 'A Dropship product cannot move to another shop'; end if;
  v_old := to_jsonb(old);
  v_new := to_jsonb(new);
  select to_jsonb(p) into v_source from public.products p where p.id = old.source_product_id;
  foreach v_field in array array[
      'category_id', 'title', 'description', 'brand', 'seller_sku', 'hsn_code', 'unit', 'price_per_unit',
      'moq', 'stock_qty', 'price_slabs', 'negotiable', 'sample_available', 'sample_price',
      'lead_time_days', 'gst_rate', 'attributes', 'certifications', 'packaging_details',
      'warranty_return', 'youtube_url', 'youtube_id', 'status', 'rejection_note', 'submitted_at',
      'reviewed_by', 'created_at', 'reviewed_at', 'seo_title', 'seo_description', 'seo_image_path',
      'is_hidden', 'carton_units', 'carton_dimensions', 'carton_weight_kg', 'is_winning',
      'is_hot_selling', 'mrp', 'is_out_of_stock', 'secondary_category_id', 'winning_rank', 'hot_rank',
      'category_ranks'
  ] loop
    if v_new -> v_field is distinct from v_old -> v_field then
      new.own_fields := array_remove(new.own_fields, v_field);
      if v_new -> v_field is distinct from v_source -> v_field then
        new.own_fields := array_append(new.own_fields, v_field);
      end if;
    end if;
  end loop;
  return new;
end;
$$;
-- Options and photos of a copy may be changed now; internal.sync_dropship notes it.
drop trigger guard_dropship_copy on public.product_variants;
drop trigger guard_dropship_copy on public.product_images;

revoke all on function internal.dropship_images_differ(uuid, uuid), internal.dropship_variants_differ(uuid, uuid) from public, anon, authenticated;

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
    if v_sku !~ '^[A-Z0-9_-]+$' or length(v_sku) not between 3 and 500 then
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
        and (p.source_product_id is null) = (select q.source_product_id is null from public.products q where q.id = p_product_id) -- a Dropship copy keeps its product's SKUs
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
    if v_variant.seller_sku !~ '^[A-Z0-9_-]+$' or length(v_variant.seller_sku) not between 3 and 500 then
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
        and (p.source_product_id is null) = (select q.source_product_id is null from public.products q where q.id = p_product_id)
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
      and (p3.source_product_id is null) = (select q.source_product_id is null from public.products q where q.id = p_product_id)
      and p3.id <> p_product_id
      and pv3.seller_sku = v_sku
    limit 1;
  if v_collision is not null then
    raise exception 'SKU %L is already used by one of your variants', v_sku;
  end if;
end;
$function$;

-- Two balances per person -------------------------------------------------------------------------
alter table public.wallet_transactions add column account text not null default 'wallet'
  constraint wallet_transactions_account_check check (account in ('wallet', 'credits'));
comment on column public.wallet_transactions.account is 'wallet: Direct2Hub wallet (Core, Select). credits: Dropship credits';

-- Whatever pays or refunds a Dropship order moves credits, in every function that does it.
create function internal.wallet_account() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if new.reference like 'DDROPSHIP-%' then new.account := 'credits'; end if;
  return new;
end;
$$;
revoke all on function internal.wallet_account() from public, anon, authenticated;
create trigger wallet_account before insert on public.wallet_transactions
  for each row execute function internal.wallet_account();

create or replace function internal.wallet_balance(p_user uuid) returns numeric
language sql stable security definer set search_path to '' as $$
  select coalesce(sum(case when direction = 'credit' then amount else -amount end), 0)
  from public.wallet_transactions
  where user_id = p_user and account = 'wallet';
$$;
create function internal.credit_balance(p_user uuid) returns numeric
language sql stable security definer set search_path to '' as $$
  select coalesce(sum(case when direction = 'credit' then amount else -amount end), 0)
  from public.wallet_transactions
  where user_id = p_user and account = 'credits';
$$;
revoke all on function internal.credit_balance(uuid) from public, anon, authenticated;

alter table public.credit_purchases drop constraint credit_purchases_amount_check;
alter table public.credit_purchases add constraint credit_purchases_amount_check check (amount between 500 and 10000);

CREATE OR REPLACE FUNCTION public.complete_credit_purchase(p_order text, p_payment text, p_amount numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_purchase public.credit_purchases%rowtype;
begin
  select * into v_purchase from public.credit_purchases where gateway_order_id = p_order for update;
  if not found then raise exception 'Unknown credit purchase'; end if;
  if v_purchase.status = 'paid' then return v_purchase.amount; end if;
  if p_amount is distinct from v_purchase.amount then raise exception 'Credit purchase amount does not match'; end if;
  update public.credit_purchases set status = 'paid', gateway_payment_id = p_payment, paid_at = now() where id = v_purchase.id;
  perform pg_advisory_xact_lock(hashtext('wallet:' || v_purchase.user_id::text));
  insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference, request_id, account)
  values (v_purchase.user_id, 'credit', v_purchase.amount, 'credit_purchase', 'Credits bought online', p_payment, v_purchase.id, 'credits');
  return v_purchase.amount;
end;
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
  -- Dropship is always paid from its own credit balance (1 credit = Rs 1), never from the wallet.
  if (p_use_wallet and v_store.slug <> 'ecom-package') or v_store.slug = 'dropshopping' then
    perform pg_advisory_xact_lock(hashtext('wallet:' || v_uid::text));
    v_wallet_left := greatest(case when v_store.slug = 'dropshopping' then internal.credit_balance(v_uid)
                                   else internal.wallet_balance(v_uid) end, 0);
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

CREATE OR REPLACE FUNCTION public.order_step_history(p_order_id uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders%rowtype;
  v_last public.order_events%rowtype;
  v_field text;
  v_from text;   -- value the field has now
  v_to text;     -- value it will get
  v_current text;
  v_change public.order_events%rowtype;
  v_snap jsonb;
  v_expect jsonb;
  v_wallet numeric(12, 2);
begin
  if v_uid is null then
    raise exception 'You must be signed in' using errcode = '28000';
  end if;
  if p_action not in ('undo', 'redo') then
    raise exception 'Unknown action';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not internal.is_company_member(v_order.supplier_id) then
    raise exception 'Order not found';
  end if;

  select * into v_last
  from public.order_events
  where order_id = p_order_id
    and event in ('status_changed', 'payment_status_changed', 'step_undone', 'step_redone', 'items_changed')
    -- The payment move a product change made is part of that change.
    and not (event = 'payment_status_changed' and data->>'by' = 'items_change')
  order by created_at desc, id desc
  limit 1;
  if not found then
    raise exception 'Nothing to %', p_action;
  end if;

  -- A product change: put the order back to its snapshot (undo) or forward
  -- again (redo), with the same wallet money moving back or forward.
  if (p_action = 'undo' and (v_last.event = 'items_changed'
        or (v_last.event = 'step_redone' and v_last.data->>'field' = 'items')))
     or (p_action = 'redo' and v_last.event = 'step_undone' and v_last.data->>'field' = 'items') then
    select * into v_change from public.order_events
     where order_id = p_order_id
       and id = case when v_last.event = 'items_changed' then v_last.id else (v_last.data->>'change_id')::uuid end;
    if not found or v_change.data->'before' is null then
      raise exception 'This product change can''t be undone';
    end if;
    if v_order.status not in ('new', 'confirmed') then
      raise exception 'Products can only be changed before processing starts';
    end if;
    if v_order.payment_status = 'claimed' then
      raise exception 'The customer says they paid: confirm or reject that payment first';
    end if;
    v_snap := v_change.data->(case p_action when 'undo' then 'before' else 'after' end);
    v_expect := v_change.data->(case p_action when 'undo' then 'after' else 'before' end);
    -- Only straight back: anything changed since (a payment confirmed, a
    -- refund marked sent) and the snapshot no longer fits.
    if internal.order_snapshot(p_order_id) - 'items' is distinct from v_expect - 'items' then
      raise exception 'This order changed since; refresh and try again';
    end if;

    v_wallet := coalesce((v_change.data->>'wallet_credit')::numeric, 0);
    if v_wallet > 0 then
      perform pg_advisory_xact_lock(hashtext('wallet:' || v_order.buyer_id::text));
      if p_action = 'undo' then
        if (case when v_order.reference like 'DDROPSHIP-%' then internal.credit_balance(v_order.buyer_id)
                else internal.wallet_balance(v_order.buyer_id) end) < v_wallet then
          raise exception 'The customer has already spent the money that went back to their wallet, so this can''t be undone';
        end if;
        insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
        values (v_order.buyer_id, 'debit', v_wallet, 'adjustment',
                'Order ' || v_order.reference || ': product change undone', v_order.reference);
      else
        insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
        values (v_order.buyer_id, 'credit', v_wallet, 'refund',
                'Wallet refund: order ' || v_order.reference || ' was changed', v_order.reference);
      end if;
    end if;

    delete from public.order_items where order_id = p_order_id;
    insert into public.order_items (order_id, product_id, variant_id, quantity, unit_price, title, variant_label, unit, gst_rate)
    select p_order_id, (i->>'product_id')::uuid, nullif(i->>'variant_id', '')::uuid, (i->>'quantity')::integer,
           (i->>'unit_price')::numeric, i->>'title', i->>'variant_label', i->>'unit', (i->>'gst_rate')::numeric
      from jsonb_array_elements(v_snap->'items') i;
    perform set_config('app.order_items_edit', 'on', true);
    update public.orders
       set subtotal = (v_snap->>'subtotal')::numeric, discount = (v_snap->>'discount')::numeric,
           gst_amount = (v_snap->>'gst_amount')::numeric, item_count = (v_snap->>'item_count')::integer,
           wallet_amount = (v_snap->>'wallet_amount')::numeric, payment_status = v_snap->>'payment_status',
           paid_amount = (v_snap->>'paid_amount')::numeric, refund_due = (v_snap->>'refund_due')::numeric
     where id = p_order_id;
    perform set_config('app.order_items_edit', 'off', true);

    insert into public.order_events (order_id, event, actor_id, data, created_at)
    values (p_order_id, case p_action when 'undo' then 'step_undone' else 'step_redone' end, v_uid,
            jsonb_build_object('field', 'items', 'change_id', v_change.id), clock_timestamp());
    insert into public.notification_outbox (order_id, recipient_user_id, recipient_phone, template, payload)
    values (p_order_id, v_order.buyer_id, nullif(trim(coalesce(v_order.delivery->>'phone', '')), ''), 'order_updated_buyer',
            jsonb_build_object('reference', v_order.reference));
    return jsonb_build_object('field', 'items');
  end if;

  if p_action = 'redo' then
    if v_last.event <> 'step_undone' then
      raise exception 'Nothing to redo';
    end if;
    v_field := v_last.data->>'field';
    v_from := v_last.data->>'to';
    v_to := v_last.data->>'from';
  else
    if v_last.event = 'step_undone' then
      raise exception 'Nothing to undo';
    end if;
    v_field := case v_last.event
      when 'payment_status_changed' then 'payment_status'
      when 'status_changed' then 'status'
      else v_last.data->>'field'
    end;
    v_from := v_last.data->>'to';
    v_to := v_last.data->>'from';
    -- Customer-only changes (payment claim, quotation rejection) are decided by
    -- the kind of change, not by who made it: a supplier testing with their own
    -- buyer account must still be able to undo their supplier actions.
    if (v_field = 'payment_status' and v_from = 'claimed')
       or (v_field = 'status' and v_to = 'quoted' and v_from = 'new') then
      raise exception 'That change was made by the customer and can''t be undone';
    end if;
  end if;

  v_current := case v_field when 'status' then v_order.status else v_order.payment_status end;
  if v_field not in ('status', 'payment_status') or v_current is distinct from v_from or v_to is null then
    raise exception 'This order changed since; refresh and try again';
  end if;
  if v_last.data->>'by' = 'items_change' then
    raise exception 'That payment change came from changing the products; change the products again instead';
  end if;
  if v_field = 'status' and v_from = 'cancelled' and v_order.wallet_amount > 0 then
    raise exception 'This cancellation refunded wallet credit, so it can''t be undone';
  end if;

  perform set_config('app.order_step_history', 'on', true);
  if v_field = 'status' then
    update public.orders
    set status = v_to,
        -- Leaving a stage clears its timestamp; reaching one sets it.
        shipped_at = case when v_to = 'shipped' then coalesce(shipped_at, now())
                          when v_to in ('new', 'quoted', 'confirmed', 'processing') then null
                          else shipped_at end,
        delivered_at = case when v_to = 'delivered' then coalesce(delivered_at, now())
                            when v_to <> 'delivered' then null end,
        cancelled_at = case when v_to = 'cancelled' then coalesce(cancelled_at, now()) else null end,
        rejection_reason = case when v_to = 'cancelled'
                                then coalesce(rejection_reason, v_last.data->>'reason')
                                else null end
    where id = p_order_id;
  else
    update public.orders
    set payment_status = v_to,
        payment_confirmed_by = case when v_to = 'paid' then v_uid else null end,
        payment_confirmed_at = case when v_to = 'paid' then now() else null end
    where id = p_order_id;
  end if;
  perform set_config('app.order_step_history', 'off', true);

  -- clock_timestamp() sorts after the audit row written in this transaction.
  insert into public.order_events (order_id, event, actor_id, data, created_at)
  values (
    p_order_id,
    case p_action when 'undo' then 'step_undone' else 'step_redone' end,
    v_uid,
    jsonb_build_object('field', v_field, 'from', v_from, 'to', v_to, 'reason', v_order.rejection_reason),
    clock_timestamp()
  );

  return jsonb_build_object('field', v_field, 'from', v_from, 'to', v_to);
end;
$function$;

CREATE OR REPLACE FUNCTION public.merge_accounts(p_a uuid, p_b uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_keep auth.users%rowtype;
  v_gone auth.users%rowtype;
  v_balance numeric;
begin
  if p_a is null or p_b is null or p_a = p_b then
    raise exception 'merge_not_allowed';
  end if;
  -- Same lock as checkout (create_orders_from_cart), in a fixed order.
  perform pg_advisory_xact_lock(hashtext('wallet:' || least(p_a, p_b)::text));
  perform pg_advisory_xact_lock(hashtext('wallet:' || greatest(p_a, p_b)::text));
  perform 1 from auth.users where id in (p_a, p_b) order by id for update;

  select * into v_keep from auth.users where id in (p_a, p_b) order by created_at, id limit 1;
  select * into v_gone from auth.users where id in (p_a, p_b) and id <> v_keep.id;

  if v_keep.id is null or v_gone.id is null
     -- One email and one number at most: nothing to choose between.
     or (nullif(v_keep.email, '') is not null and nullif(v_gone.email, '') is not null)
     or (nullif(v_keep.phone, '') is not null and v_keep.phone_confirmed_at is not null
         and nullif(v_gone.phone, '') is not null)
     or coalesce(v_keep.banned_until > now(), false) or coalesce(v_gone.banned_until > now(), false)
     -- Suppliers, staff and admins keep their own logins; two-step stays meaningful.
     or (select count(*) from public.profiles where id = v_gone.id and user_type = 'buyer') <> 1
     or (select count(*) from public.profiles where id = v_keep.id and user_type in ('buyer', 'supplier')) <> 1
     or exists (select 1 from public.companies where owner_id = v_gone.id)
     or exists (select 1 from public.company_members where user_id = v_gone.id)
     or exists (select 1 from auth.mfa_factors where user_id in (v_keep.id, v_gone.id) and status = 'verified')
  then
    raise exception 'merge_not_allowed';
  end if;

  -- Rows with no "one per customer" rule: move all.
  update public.orders set buyer_id = v_keep.id where buyer_id = v_gone.id;
  update public.order_events set actor_id = v_keep.id where actor_id = v_gone.id;
  update public.quotations set accepted_by = v_keep.id where accepted_by = v_gone.id;
  update public.store_customers set buyer_id = v_keep.id where buyer_id = v_gone.id;
  update public.storefront_events set buyer_id = v_keep.id where buyer_id = v_gone.id;
  update public.notification_outbox set recipient_user_id = v_keep.id where recipient_user_id = v_gone.id;

  -- One default address.
  if exists (select 1 from public.buyer_addresses where buyer_id = v_keep.id and is_default) then
    update public.buyer_addresses set is_default = false where buyer_id = v_gone.id and is_default;
  end if;
  update public.buyer_addresses set buyer_id = v_keep.id where buyer_id = v_gone.id;

  -- One row per item: move what the kept account doesn't already have.
  update public.cart_items g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.cart_items k where k.buyer_id = v_keep.id
       and k.product_id = g.product_id and k.variant_id is not distinct from g.variant_id);
  update public.cart_coupons g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.cart_coupons k where k.buyer_id = v_keep.id and k.supplier_id = g.supplier_id);
  update public.saved_products g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.saved_products k where k.buyer_id = v_keep.id and k.product_id = g.product_id);
  update public.recently_viewed g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.recently_viewed k where k.buyer_id = v_keep.id and k.product_id = g.product_id);
  update public.account_stores g set profile_id = v_keep.id
   where g.profile_id = v_gone.id and not exists (
     select 1 from public.account_stores k where k.profile_id = v_keep.id and k.store_id = g.store_id);
  update public.order_checkout_requests g set buyer_id = v_keep.id
   where g.buyer_id = v_gone.id and not exists (
     select 1 from public.order_checkout_requests k where k.buyer_id = v_keep.id and k.key = g.key);
  -- An event both accounts claimed stays (with its reward) on the closed one.
  update public.wallet_transactions w set user_id = v_keep.id
   where w.user_id = v_gone.id and w.reason <> 'signup_bonus' and not exists (
     select 1 from public.promo_event_claims g
       join public.promo_event_claims k on k.event_key = g.event_key and k.user_id = v_keep.id
      where g.user_id = v_gone.id and g.wallet_transaction_id = w.id);
  update public.credit_purchases set user_id = v_keep.id where user_id = v_gone.id;
  update public.promo_event_claims g set user_id = v_keep.id
   where g.user_id = v_gone.id and not exists (
     select 1 from public.promo_event_claims k where k.user_id = v_keep.id and k.event_key = g.event_key);

  -- One welcome bonus. If both were already spent the wallet would go below
  -- zero; it is brought back to 0 instead.
  update public.wallet_transactions set user_id = v_keep.id
   where user_id = v_gone.id and reason = 'signup_bonus' and not exists (
     select 1 from public.wallet_transactions where user_id = v_keep.id and reason = 'signup_bonus');
  v_balance := internal.wallet_balance(v_keep.id);
  if v_balance < 0 then
    insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference)
    values (v_keep.id, 'credit', -v_balance, 'adjustment', 'Wallet set to 0 after joining two accounts', 'merge');
  end if;

  -- Logins. Free them on the closed account first (both are unique).
  delete from auth.sessions where user_id = v_gone.id;
  delete from auth.one_time_tokens where user_id in (v_keep.id, v_gone.id);
  update auth.users
     set email = null, email_confirmed_at = null, phone = null, phone_confirmed_at = null,
         email_change = '', phone_change = '', encrypted_password = '', confirmation_token = '', recovery_token = '',
         email_change_token_new = '', email_change_token_current = '', phone_change_token = '',
         banned_until = '2999-12-31', updated_at = now()
   where id = v_gone.id;
  update public.profiles set email = null, phone = null where id = v_gone.id;

  if nullif(v_gone.email, '') is not null then
    update auth.users set email = v_gone.email, email_confirmed_at = v_gone.email_confirmed_at,
           email_change = '', email_change_token_new = '', email_change_token_current = ''
     where id = v_keep.id;
  end if;
  if nullif(v_gone.phone, '') is not null and v_gone.phone_confirmed_at is not null then
    -- on_auth_user_phone_confirmed copies it to the profile as verified.
    update auth.users set phone = v_gone.phone, phone_confirmed_at = v_gone.phone_confirmed_at,
           phone_change = '', phone_change_token = ''
     where id = v_keep.id;
  end if;

  -- Sign-in methods (Google, email, phone). Email and phone ones are named
  -- after their user, so they are renamed as they move.
  update auth.identities g
     set user_id = v_keep.id,
         provider_id = case when g.provider in ('email', 'phone') then v_keep.id::text else g.provider_id end,
         identity_data = case when g.provider in ('email', 'phone')
           then g.identity_data || jsonb_build_object('sub', v_keep.id::text) else g.identity_data end,
         updated_at = now()
   where g.user_id = v_gone.id and not exists (
     select 1 from auth.identities k where k.user_id = v_keep.id and k.provider = g.provider);
  update auth.users u
     set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('providers',
           (select coalesce(jsonb_agg(distinct i.provider), '[]'::jsonb) from auth.identities i where i.user_id = u.id)),
         updated_at = now()
   where u.id = v_keep.id;

  -- Fill only what the kept profile is missing.
  update public.profiles k
     set email = nullif((select u.email from auth.users u where u.id = k.id), ''),
         full_name = coalesce(nullif(k.full_name, ''), g.full_name),
         avatar_path = coalesce(k.avatar_path, g.avatar_path),
         business_type = coalesce(k.business_type, g.business_type),
         no_gstin = case when k.gstin is null and g.gstin is null then k.no_gstin or g.no_gstin else false end,
         gst_business_name = case when k.gstin is null then g.gst_business_name else k.gst_business_name end,
         gst_address = case when k.gstin is null then g.gst_address else k.gst_address end,
         gstin = coalesce(k.gstin, g.gstin),
         signup_bonus_celebrated_at = coalesce(k.signup_bonus_celebrated_at, g.signup_bonus_celebrated_at)
    from public.profiles g
   where k.id = v_keep.id and g.id = v_gone.id;

  insert into public.audit_logs (actor_id, entity_type, entity_id, action, meta)
  values (v_keep.id, 'profiles', v_keep.id, 'account_merged', jsonb_build_object('closed_account', v_gone.id));
  return v_keep.id;
end;
$function$;

drop function public.adjust_buyer_wallet(uuid, uuid, text, numeric, text, uuid);
CREATE OR REPLACE FUNCTION public.adjust_buyer_wallet(p_company uuid, p_buyer uuid, p_direction text, p_amount numeric, p_reason text, p_request uuid, p_account text DEFAULT 'wallet'::text)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_id uuid;
begin
  if not internal.is_platform_owner(p_company) then
    raise exception 'wallet_not_allowed' using errcode = '42501';
  end if;
  if p_account is null or p_account not in ('wallet', 'credits') then
    raise exception 'wallet_bad_input';
  end if;
  if p_direction is null or p_direction not in ('credit', 'debit')
     or p_amount is null or not (p_amount > 0 and p_amount <= 50000) or p_amount <> round(p_amount, 2)
     or char_length(v_reason) not between 3 and 200 or p_request is null then
    raise exception 'wallet_bad_input';
  end if;
  if p_buyer = (select auth.uid()) then
    raise exception 'wallet_own' using errcode = '42501';
  end if;
  -- A buyer, or anyone in this company's customer list (team members and other
  -- suppliers buy too). Never an admin or an account closed by joining.
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
     where p.id = p_buyer
       and p.user_type <> 'admin'
       and (nullif(u.email, '') is not null or nullif(u.phone, '') is not null)
       and (p.user_type = 'buyer'
         or exists (select 1 from public.store_customers s
                     where s.supplier_id = p_company and s.buyer_id = p_buyer))
  ) then
    raise exception 'wallet_not_allowed' using errcode = '42501';
  end if;

  -- Same lock as checkout, so money can't be spent and removed at once.
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_buyer::text));
  if exists (select 1 from public.wallet_transactions where request_id = p_request) then
    return case p_account when 'credits' then internal.credit_balance(p_buyer) else internal.wallet_balance(p_buyer) end;
  end if;
  if p_direction = 'debit'
     and (case p_account when 'credits' then internal.credit_balance(p_buyer) else internal.wallet_balance(p_buyer) end) < p_amount then
    raise exception 'wallet_too_low';
  end if;

  insert into public.wallet_transactions (user_id, direction, amount, reason, description, reference, request_id, account)
  values (p_buyer, p_direction, p_amount, 'supplier_adjustment', v_reason, 'Direct2Hub', p_request, p_account)
  returning id into v_id;
  insert into public.audit_logs (actor_id, entity_type, entity_id, action, meta)
  values ((select auth.uid()), 'profiles', p_buyer,
          case p_direction when 'credit' then 'wallet_added' else 'wallet_removed' end,
          jsonb_build_object('amount', p_amount, 'reason', v_reason, 'transaction', v_id, 'account', p_account));
  return case p_account when 'credits' then internal.credit_balance(p_buyer) else internal.wallet_balance(p_buyer) end;
end;
$function$;
revoke all on function public.adjust_buyer_wallet(uuid, uuid, text, numeric, text, uuid, text) from public, anon;
grant execute on function public.adjust_buyer_wallet(uuid, uuid, text, numeric, text, uuid, text) to authenticated, service_role;

drop function public.platform_wallet(uuid, uuid);
CREATE OR REPLACE FUNCTION public.platform_wallet(p_company uuid, p_buyer uuid, p_account text DEFAULT 'wallet'::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when internal.is_platform_owner(p_company) then jsonb_build_object(
    'balance', case p_account when 'credits' then internal.credit_balance(p_buyer) else internal.wallet_balance(p_buyer) end,
    'entries', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (
        select id, direction, amount, reason, description, reference, created_at
          from public.wallet_transactions
         where user_id = p_buyer and account = p_account
         order by created_at desc limit 50) t), '[]'::jsonb)) end;
$function$;
revoke all on function public.platform_wallet(uuid, uuid, text) from public, anon;
grant execute on function public.platform_wallet(uuid, uuid, text) to authenticated, service_role;
