-- Products with many sizes or shades (Package): up to 200 options and 20 photos.
-- Photos also keep their description when a product is saved again.
CREATE OR REPLACE FUNCTION public.replace_product_images(p_product_id uuid, p_paths text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_supplier uuid;
  v_path text;
  v_idx int := 0;
  v_alts jsonb;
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

  if p_paths is not null and array_length(p_paths, 1) > 20 then
    raise exception 'Products can have up to 20 images';
  end if;

  foreach v_path in array coalesce(p_paths, ARRAY[]::text[])
  loop
    if v_path is null or btrim(v_path) = '' then
      raise exception 'Image path cannot be empty';
    end if;
  end loop;

  -- Saved photos keep their description; it also links a photo to an option (e.g. a shade).
  select jsonb_object_agg(path, alt) into v_alts
    from public.product_images where product_id = p_product_id;

  delete from public.product_images where product_id = p_product_id;
  foreach v_path in array coalesce(p_paths, ARRAY[]::text[])
  loop
    insert into public.product_images (product_id, path, sort, alt)
    values (p_product_id, v_path, v_idx, v_alts->>v_path);
    v_idx := v_idx + 1;
  end loop;
end;
$function$;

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
    if v_sku !~ '^[A-Z0-9_-]{3,30}$' then
      raise exception 'Variant %s: SKU must be 3-30 chars (letters, numbers, - or _)', v_idx;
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
  if v_unit is null or v_unit not in ('pcs', 'kg', 'box', 'mtr', 'ltr') then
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
  if v_gst is not null and v_gst not in (0, 5, 12, 18, 28) then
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
  if v_image_count < 3 then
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
    if v_variant.seller_sku !~ '^[A-Z0-9_-]{3,30}$' then
      raise exception 'Variant SKU %L must be 3-30 chars using letters, numbers, - or _', v_variant.seller_sku;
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
      and p3.id <> p_product_id
      and pv3.seller_sku = v_sku
    limit 1;
  if v_collision is not null then
    raise exception 'SKU %L is already used by one of your variants', v_sku;
  end if;
end;
$function$;
