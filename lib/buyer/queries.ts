import type { SupabaseClient } from "@supabase/supabase-js";
import type { CustomerPrices } from "@/lib/pricing";
import { attachListingExtras, fetchCustomerPriceMap } from "@/lib/storefront";

// ---------------------------------------------------------------------------
// Saved products
// ---------------------------------------------------------------------------

export type SavedProductRecord = {
  id: string;
  product_id: string;
  created_at: string;
  product: {
    id: string;
    title: string;
    unit: string;
    moq: number;
    negotiable: boolean;
    mrp: number | null;
    is_out_of_stock: boolean | null;
    is_winning: boolean | null;
    is_hot_selling: boolean | null;
    images: { path: string; sort: number }[];
    supplier: {
      id: string;
      business_name: string;
      city: string;
      state: string;
      logo_path: string | null;
    } | null;
    pricing: CustomerPrices | null;
  };
};

export async function getBuyerSavedProducts(
  supabase: SupabaseClient,
  buyerId: string,
  page = 1,
  perPage = 24,
  /** Only this shop's products: the shops never mix. */
  storeId?: string | null,
) {
  const from = (page - 1) * perPage;
  const to = from + perPage - 1;

  let query = supabase
    .from("saved_products")
    .select(
      `
        id, product_id, created_at,
        product:product_id!inner(store_id,
          id, title, unit, moq, mrp, is_out_of_stock, is_winning, is_hot_selling, negotiable, supplier_id,
          images:product_images(path, sort),
          supplier:supplier_id(id, business_name, city, state, logo_path)
        )
      `,
      { count: "exact" },
    )
    .eq("buyer_id", buyerId);
  if (storeId) query = query.eq("product.store_id", storeId);
  const { data, count } = await query.order("created_at", { ascending: false }).range(from, to);

  const rows = (data ?? []) as unknown as SavedProductRecord[];
  const productIds = rows
    .map((r) => r.product?.id)
    .filter((id): id is string => typeof id === "string" && Boolean(id));

  // The FK `supplier` join above already returns the supplier row — a second
  // `fetchSupplierMap` would duplicate that query, so only prices are enriched.
  const priceMap = await fetchCustomerPriceMap(supabase, productIds);

  const products = rows.map((r) => {
    if (!r.product) return null;
    const p = r.product;
    return {
      ...p,
      supplier: p.supplier ?? null,
      pricing: priceMap.get(p.id) ?? null,
    };
  }).filter((p): p is NonNullable<typeof p> => p != null);

  return {
    // Package cards show prices with GST.
    products: await attachListingExtras(supabase, products),
    total: count ?? 0,
    page,
    perPage,
    totalPages: Math.ceil((count ?? 0) / perPage),
  };
}

// ---------------------------------------------------------------------------
// Recommendation interests
// ---------------------------------------------------------------------------

/**
 * Categories the buyer has recently viewed or saved, newest activity first.
 * Used only to pick a homepage recommendation slice; no profile is inferred or
 * stored.
 */
export async function getBuyerInterestCategoryIds(
  supabase: SupabaseClient,
  buyerId: string,
  /** History of this shop only: what someone views in one shop says nothing in another. */
  storeId: string,
  limit = 3,
): Promise<string[]> {
  const [recent, saved] = await Promise.all([
    supabase
      .from("recently_viewed")
      .select("last_viewed_at, product:product_id!inner(category_id, store_id)")
      .eq("buyer_id", buyerId)
      .eq("product.store_id", storeId)
      .order("last_viewed_at", { ascending: false })
      .limit(12),
    supabase
      .from("saved_products")
      .select("created_at, product:product_id!inner(category_id, store_id)")
      .eq("buyer_id", buyerId)
      .eq("product.store_id", storeId)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  const rows = [
    ...(recent.data ?? []),
    ...(saved.data ?? []),
  ] as unknown as { product: { category_id: string | null } | null }[];

  const seen = new Set<string>();
  const categoryIds: string[] = [];
  for (const row of rows) {
    const id = row.product?.category_id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    categoryIds.push(id);
    if (categoryIds.length === limit) break;
  }
  return categoryIds;
}

// ---------------------------------------------------------------------------
// Recently viewed
// ---------------------------------------------------------------------------

export type RecentlyViewedRecord = {
  id: string;
  product_id: string;
  last_viewed_at: string;
  product: {
    id: string;
    title: string;
    unit: string;
    moq: number;
    negotiable: boolean;
    mrp: number | null;
    is_out_of_stock: boolean | null;
    is_winning: boolean | null;
    is_hot_selling: boolean | null;
    images: { path: string; sort: number }[];
    supplier: {
      id: string;
      business_name: string;
      city: string;
      state: string;
      logo_path: string | null;
    } | null;
    pricing: CustomerPrices | null;
  };
};

export async function getBuyerRecentlyViewed(
  supabase: SupabaseClient,
  buyerId: string,
  page = 1,
  perPage = 24,
  /** Only this shop's products (home pages); all shops when not given. */
  storeId?: string | null,
) {
  const from = (page - 1) * perPage;
  const to = from + perPage - 1;

  let query = supabase
    .from("recently_viewed")
    .select(
      `
        id, product_id, last_viewed_at,
        product:product_id!inner(store_id, 
          id, title, unit, moq, mrp, is_out_of_stock, is_winning, is_hot_selling, negotiable, supplier_id,
          images:product_images(path, sort),
          supplier:supplier_id(id, business_name, city, state, logo_path)
        )
      `,
      { count: "exact" },
    )
    .eq("buyer_id", buyerId);
  if (storeId) query = query.eq("product.store_id", storeId);
  // Sold-out products are listed only under "Out of stock".
  query = query.eq("product.is_out_of_stock", false);
  const { data, count } = await query.order("last_viewed_at", { ascending: false }).range(from, to);

  const rows = (data ?? []) as unknown as RecentlyViewedRecord[];
  const productIds = rows
    .map((r) => r.product?.id)
    .filter((id): id is string => typeof id === "string" && Boolean(id));

  // Same as saved tab: supplier already joined above, only enrich prices.
  const priceMap = await fetchCustomerPriceMap(supabase, productIds);

  const products = rows.map((r) => {
    if (!r.product) return null;
    const p = r.product;
    return {
      ...p,
      supplier: p.supplier ?? null,
      pricing: priceMap.get(p.id) ?? null,
    };
  }).filter((p): p is NonNullable<typeof p> => p != null);

  return {
    // Package cards show prices with GST.
    products: await attachListingExtras(supabase, products),
    total: count ?? 0,
    page,
    perPage,
    totalPages: Math.ceil((count ?? 0) / perPage),
  };
}

// ---------------------------------------------------------------------------
// Check if a product is saved by the buyer
// ---------------------------------------------------------------------------

export async function isProductSaved(
  supabase: SupabaseClient,
  buyerId: string,
  productId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("saved_products")
    .select("id")
    .eq("buyer_id", buyerId)
    .eq("product_id", productId)
    .maybeSingle();
  return data != null;
}
