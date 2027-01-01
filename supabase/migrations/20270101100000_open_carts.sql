-- Dashboard → Carts: what customers put in their cart and have not ordered yet, so the team can
-- remind them. Customers' carts stay private: only Direct2Hub's owner and full-access team get rows.
create function public.platform_carts(p_company uuid, p_store uuid)
returns table (
  line_id uuid, buyer_id uuid, product_id uuid, variant_id uuid, title text, variant_label text, sku text,
  quantity integer, added_at timestamptz, marketing boolean, in_stock boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.buyer_id, c.product_id, c.variant_id, p.title, v.label, coalesce(v.seller_sku, p.seller_sku),
         c.quantity, c.updated_at, coalesce(b.marketing_opt_in, true),
         p.status = 'approved' and not p.is_hidden and not p.is_out_of_stock
    from public.cart_items c
    join public.products p on p.id = c.product_id
    left join public.product_variants v on v.id = c.variant_id
    join public.profiles b on b.id = c.buyer_id
    join auth.users u on u.id = c.buyer_id
   where p_company = '0d7e57e1-afa2-46ea-937d-49b06edc360a'
     and (exists (select 1 from public.companies o where o.id = p_company and o.owner_id = (select auth.uid()))
          or exists (select 1 from public.company_members m
                      where m.company_id = p_company and m.user_id = (select auth.uid()) and m.role = 'supplier'))
     and p.supplier_id = p_company
     and c.store_id = p_store
     and not internal.is_team(c.buyer_id)
     and coalesce(u.email, '') not like '%@example.com'
$$;
revoke all on function public.platform_carts(uuid, uuid) from public, anon;
grant execute on function public.platform_carts(uuid, uuid) to authenticated;
