-- Package, owner 2026-12-24: publish the 16 marketplace print products (Meesho, Amazon, Flipkart).
do $$
declare
  v_product record;
begin
  perform set_config('app.internal_guard_bypass', 'on', true);
  for v_product in
    select p.id, p.created_at
      from public.products p join public.stores s on s.id = p.store_id
     where s.slug = 'ecom-package' and p.seller_sku like 'D2P-MP-%' and p.status = 'draft'
  loop
    perform internal.validate_product_for_approval(v_product.id);
    -- Listed after the main range.
    update public.products set status = 'approved', rejection_note = null, reviewed_at = v_product.created_at where id = v_product.id;
  end loop;
end $$;
