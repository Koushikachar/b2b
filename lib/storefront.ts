import { OUT_OF_STOCK } from "@/lib/stock";
import { categoryRankColumn } from "@/lib/category-order";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CustomerPrices } from "@/lib/pricing";
import { closestProducts, lowestPiecePrice, priceWithGst, type PackPrice } from "@/shops/package/sizes-and-prices";
import {
  CATALOGUE_PAGE_SIZE,
  encodeCatalogueCursor,
  type CatalogueCursor,
  type CatalogueFilters,
} from "@/lib/catalogue";
import { decodeImageResultToken } from "@/lib/ai/image-result-token";

/** PostgREST filter: main or second category is one of `ids` (database uuids). */
export function inEitherCategory(ids: string[]): string {
  // Only uuids reach the filter string, so it can't be used to inject filters.
  const list = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).join(",");
  return `category_id.in.(${list}),secondary_category_id.in.(${list})`;
}

type StorefrontSupplier = {
  id: string;
  business_name: string;
  city: string;
  state: string;
  logo_path: string | null;
};

export async function fetchSupplierMap(
  supabase: SupabaseClient,
  ids: (string | null | undefined)[],
): Promise<Map<string, StorefrontSupplier>> {
  const unique = [...new Set(ids.filter((id) => typeof id === "string" && id))] as string[];
  const map = new Map<string, StorefrontSupplier>();
  if (unique.length === 0) return map;

  const { data } = await supabase
    .from("storefront_suppliers")
    .select("id, business_name, city, state, logo_path")
    .in("id", unique);

  for (const s of (data ?? []) as StorefrontSupplier[]) {
    map.set(s.id, s);
  }

  return map;
}

type StorefrontPriceRow = {
  product_id: string;
  customer_price: number;
  customer_sample_price: number | null;
  customer_price_slabs: CustomerPrices["customer_price_slabs"];
  customer_variant_prices: CustomerPrices["customer_variant_prices"];
};

/**
 * Base prices and supplier margins are private, so customer prices come from the
 * storefront_prices view (which computes them) rather than from products. The
 * view filters on the same approved / not-hidden condition as the product
 * queries, so every product the storefront can see has a pricing row.
 */
export async function fetchCustomerPriceMap(
  supabase: SupabaseClient,
  ids: (string | null | undefined)[],
): Promise<Map<string, CustomerPrices>> {
  const unique = [...new Set(ids.filter((id) => typeof id === "string" && id))] as string[];
  const map = new Map<string, CustomerPrices>();
  if (unique.length === 0) return map;

  const { data, error } = await supabase
    .from("storefront_prices")
    .select(
      "product_id, customer_price, customer_sample_price, customer_price_slabs, customer_variant_prices",
    )
    .in("product_id", unique);

  if (error) {
    // Degrade to "Price on request" rather than failing the page, but make the
    // cause visible: a missing storefront_prices view looks like empty data.
    console.error(
      "fetchCustomerPriceMap failed:",
      error.code,
      error.message,
    );
  }

  for (const row of (data ?? []) as StorefrontPriceRow[]) {
    map.set(row.product_id, {
      customer_price: Number(row.customer_price),
      customer_sample_price:
        row.customer_sample_price == null ? null : Number(row.customer_sample_price),
      customer_price_slabs: row.customer_price_slabs ?? [],
      customer_variant_prices: row.customer_variant_prices ?? [],
    });
  }

  return map;
}

/** The API returns the one linked shop as an object; its types say a list. */
const shopOf = (row: { store?: unknown }) => (row.store ?? null) as { slug: string } | null;

// ---------------------------------------------------------------------------
// Storefront navigation categories (header rail)
// ---------------------------------------------------------------------------

/**
 * Adds `mrp`, `is_out_of_stock` and the Winning / Hot Selling flags to listing
 * rows (e.g. RPC results that do not carry them) with a single read. On error
 * the rows render without MRP or badges.
 */
type ListingExtras = {
  mrp: number | null;
  is_out_of_stock: boolean;
  /** Shown for Select only (lib/stock.ts). */
  stock_qty: number | null;
  store: { slug: string } | null;
  is_winning: boolean;
  is_hot_selling: boolean;
  /** Package only, GST included: the lowest pack and price per box. */
  pack_price: PackPrice | null;
};

async function fetchPackPrices(supabase: SupabaseClient, products: { id: string; title: string; gst_rate: number | null }[]) {
  const map = new Map<string, PackPrice>();
  if (products.length === 0) return map;
  const ids = products.map((p) => p.id);
  const [prices, { data, error }] = await Promise.all([
    fetchCustomerPriceMap(supabase, ids),
    supabase.from("products").select("id, variants:product_variants(id, label)").in("id", ids),
  ]);
  if (error) console.error("fetchPackPrices failed:", error.code);
  const options = new Map((data ?? []).map((row) => [row.id as string, row.variants as { id: string; label: string }[]]));
  for (const product of products) {
    const pricing = prices.get(product.id);
    if (pricing?.customer_price == null) continue;
    const from = priceWithGst(pricing.customer_price, product.gst_rate);
    const byId = new Map(pricing.customer_variant_prices.map((v) => [v.id, priceWithGst(Number(v.customer_price), product.gst_rate)]));
    const piece = lowestPiecePrice(product.title, from,
      (options.get(product.id) ?? []).map((v) => ({ label: v.label, price: byId.get(v.id) })));
    map.set(product.id, { from, piece });
  }
  return map;
}

export async function attachListingExtras<T extends { id: string }>(
  supabase: SupabaseClient,
  products: T[],
): Promise<(T & ListingExtras)[]> {
  const ids = [...new Set(products.map((p) => p.id))];
  type Row = { id: string; title: string; gst_rate: number | null; store: { slug: string } | null; mrp: number | null; is_out_of_stock: boolean | null; stock_qty: number | null; is_winning: boolean | null; is_hot_selling: boolean | null };
  const extras = new Map<string, Row>();
  if (ids.length > 0) {
    const { data, error } = await supabase
      .from("products")
      .select("id, title, gst_rate, store:store_id(slug), mrp, is_out_of_stock, stock_qty, is_winning, is_hot_selling")
      .in("id", ids);
    if (error) console.error("attachListingExtras failed:", error.code);
    for (const row of (data ?? []) as unknown as Row[]) {
      extras.set(row.id, row);
    }
  }
  const packPrices = await fetchPackPrices(supabase, [...extras.values()].filter((row) => row.store?.slug === "ecom-package"));
  return products.map((p) => {
    const extra = extras.get(p.id);
    return {
      ...p,
      mrp: extra?.mrp != null ? Number(extra.mrp) : null,
      is_out_of_stock: extra?.is_out_of_stock === true,
      stock_qty: extra?.stock_qty ?? null,
      store: extra?.store ?? null,
      is_winning: extra?.is_winning === true,
      is_hot_selling: extra?.is_hot_selling === true,
      pack_price: packPrices.get(p.id) ?? null,
    };
  });
}

export async function getNavigationCategories(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("categories")
    .select("id, name, slug")
    .eq("is_active", true)
    .order("sort_order")
    .order("name");
  return (data ?? []) as { id: string; name: string; slug: string }[];
}

// ---------------------------------------------------------------------------
// Homepage data (split so sections can stream independently)
// ---------------------------------------------------------------------------

export async function getHomeCategories(supabase: SupabaseClient, storeId?: string | null) {
  const { data } = await supabase
    .from("categories")
    .select("id, name, slug, image_path")
    .eq("is_active", true)
    .order("sort_order")
    .order("name");

  const categories = (data ?? []) as { id: string; name: string; slug: string; image_path: string | null }[];

  // Product counts per category.
  const counts = await getCategoryProductCounts(
    supabase,
    categories.map((c) => c.id),
    storeId,
  );

  const soldOut = await countOutOfStock(supabase, storeId);

  return [
    ...categories.map((c) => ({ ...c, product_count: counts[c.id] ?? 0 })),
    ...(soldOut > 0 ? [{ ...OUT_OF_STOCK, product_count: soldOut }] : []),
  ];
}

export async function getHomeProducts(supabase: SupabaseClient, storeId?: string | null) {
  let qb = supabase
    .from("products")
    .select(
      "id, title, unit, moq, mrp, is_out_of_stock, stock_qty, store:store_id(slug), is_winning, is_hot_selling, negotiable, created_at, supplier_id, category:category_id(name, slug), images:product_images(path, sort)",
    )
    .eq("status", "approved")
    .eq("is_hidden", false)
    .eq("is_out_of_stock", false);
  if (storeId) qb = qb.eq("store_id", storeId);
  const { data } = await qb
    .order("listed_at", { ascending: false })
    .limit(12);

  const products = data ?? [];
  const ids = products.map((p) => p.id as string);
  const [supplierMap, priceMap] = await Promise.all([
    fetchSupplierMap(
      supabase,
      products.map((p) => p.supplier_id as string),
    ),
    fetchCustomerPriceMap(supabase, ids),
  ]);

  return products.map((p) => ({
    ...p,
    supplier: supplierMap.get(p.supplier_id as string) ?? null,
    store: shopOf(p),
    pricing: priceMap.get(p.id as string) ?? null,
  }));
}

/** Showcase flags a supplier can switch on per product. */
export type ShowcaseFlag = "is_winning" | "is_hot_selling";

/** Supplier-set position per showcase (Products → Arrange); null = unranked. */
export const SHOWCASE_RANK = { is_winning: "winning_rank", is_hot_selling: "hot_rank" } as const;

/**
 * Products a supplier flagged for a showcase row (winning, hot selling).
 * Supplier-arranged order first, then the newest. Real flag data only.
 */
export async function getFlaggedPage(
  supabase: SupabaseClient,
  flag: ShowcaseFlag,
  limit = 8,
  storeId?: string | null,
  offset = 0,
  includeTotal = true,
) {
  let qb = supabase
    .from("products")
    .select(
      "id, title, unit, moq, mrp, is_out_of_stock, stock_qty, store:store_id(slug), is_winning, is_hot_selling, negotiable, created_at, supplier_id, category:category_id(name, slug), images:product_images(path, sort)",
      includeTotal ? { count: "exact" } : {},
    )
    .eq("status", "approved")
    .eq("is_hidden", false)
    .eq("is_out_of_stock", false)
    .eq(flag, true);
  if (storeId) qb = qb.eq("store_id", storeId);
  const { data, count, error } = await qb
    .order(SHOWCASE_RANK[flag], { ascending: true, nullsFirst: false })
    .order("listed_at", { ascending: false })
    .order("id") // a fixed order, so pages never repeat or skip a product
    .range(offset, offset + limit - 1);
  if (error?.code === "PGRST103" && offset > 0) return { products: [], total: 0 };
  if (error) throw error;

  const products = data ?? [];
  const ids = products.map((p) => p.id as string);
  const [supplierMap, priceMap] = await Promise.all([
    fetchSupplierMap(
      supabase,
      products.map((p) => p.supplier_id as string),
    ),
    fetchCustomerPriceMap(supabase, ids),
  ]);

  const rows = products.map((p) => ({
    ...p,
    supplier: supplierMap.get(p.supplier_id as string) ?? null,
    store: shopOf(p),
    pricing: priceMap.get(p.id as string) ?? null,
  }));
  return { products: rows, total: count ?? rows.length };
}

export async function getFlaggedProducts(
  supabase: SupabaseClient,
  flag: ShowcaseFlag,
  limit = 8,
  storeId?: string | null,
  offset = 0,
) {
  return (await getFlaggedPage(supabase, flag, limit, storeId, offset, false)).products;
}

export const getWinningProducts = (supabase: SupabaseClient, limit = 8, storeId?: string | null) =>
  getFlaggedProducts(supabase, "is_winning", limit, storeId);

export const getHotSellingProducts = (supabase: SupabaseClient, limit = 8, storeId?: string | null) =>
  getFlaggedProducts(supabase, "is_hot_selling", limit, storeId);

/**
 * Homepage recommendations. Callers pass the categories a buyer has shown
 * interest in (viewed/saved); guests pass none. When the category slice has no
 * listings yet we fall back to the newest approved products instead of showing
 * an empty section.
 */
export async function getRecommendedProducts(
  supabase: SupabaseClient,
  categoryIds: string[],
  limit = 8,
  storeId?: string | null,
) {
  const select =
    "id, title, unit, moq, mrp, is_out_of_stock, stock_qty, store:store_id(slug), is_winning, is_hot_selling, negotiable, created_at, supplier_id, images:product_images(path, sort)";

  const run = (ids: string[]) => {
    let query = supabase
      .from("products")
      .select(select)
      .eq("status", "approved")
      .eq("is_hidden", false)
      .eq("is_out_of_stock", false);
    if (storeId) query = query.eq("store_id", storeId);
    if (ids.length > 0) query = query.or(inEitherCategory(ids));
    return query.order("listed_at", { ascending: false }).limit(limit);
  };

  let { data } = await run(categoryIds);
  if ((data ?? []).length === 0 && categoryIds.length > 0) {
    ({ data } = await run([]));
  }

  const products = data ?? [];
  const [supplierMap, priceMap] = await Promise.all([
    fetchSupplierMap(
      supabase,
      products.map((p) => p.supplier_id as string),
    ),
    fetchCustomerPriceMap(
      supabase,
      products.map((p) => p.id as string),
    ),
  ]);

  // Adds MRP, stock and badges, and Package's price with GST.
  return attachListingExtras(supabase, products.map((p) => ({
    ...p,
    id: p.id as string,
    supplier: supplierMap.get(p.supplier_id as string) ?? null,
    store: shopOf(p),
    pricing: priceMap.get(p.id as string) ?? null,
  })));
}

// ---------------------------------------------------------------------------
// Shared storefront catalogue (homepage + /products)
// ---------------------------------------------------------------------------

export type CatalogueProduct = {
  id: string;
  title: string;
  unit: string;
  moq: number;
  negotiable: boolean;
  mrp?: number | null;
  is_out_of_stock?: boolean;
  is_winning?: boolean;
  is_hot_selling?: boolean;
  pricing: { customer_price: number } | null;
  images: { path: string; sort: number }[];
  supplier: {
    business_name: string;
    city: string;
    state: string;
    logo_path: string | null;
  } | null;
};

export type CataloguePage = {
  items: CatalogueProduct[];
  nextCursor: string | null;
  total: number;
  /** Nothing matched the search: these are the closest products instead. */
  similar?: boolean;
};

type RawCataloguePage = {
  items?: CatalogueProduct[];
  nextCursor?: CatalogueCursor | null;
  total?: number;
  similar?: boolean;
};

/**
 * Keyset-paginated catalogue used by the homepage and /products.
 *
 * The RPC applies the same approved / not-hidden rule plus supplier
 * verification, so a signed-out visitor can never page into a draft, hidden
 * or unverified listing. Price values are customer-facing only.
 */
export async function getCataloguePage(
  supabase: SupabaseClient,
  filters: CatalogueFilters,
  cursor: CatalogueCursor | null = null,
  storeId?: string | null,
): Promise<CataloguePage> {
  const candidateIds = decodeImageResultToken(filters.imageToken) ?? null;

  const { data, error } = await supabase.rpc("list_storefront_products", {
    p_query: filters.query || null,
    p_category_slug: filters.categorySlug || null,
    p_sort: filters.sort,
    p_min_price: filters.minPrice ?? null,
    p_max_price: filters.maxPrice ?? null,
    p_min_moq: filters.minMoq ?? null,
    p_max_moq: filters.maxMoq ?? null,
    p_negotiable: !!filters.negotiable,
    p_sample_available: !!filters.sampleAvailable,
    p_candidate_ids: candidateIds,
    p_cursor: cursor,
    p_limit: CATALOGUE_PAGE_SIZE,
    p_store_id: storeId ?? null,
  });

  if (error) {
    throw new Error(`Catalogue query failed: ${error.message}`);
  }

  const page = (data ?? {}) as RawCataloguePage;
  const nextCursor =
    page.nextCursor && typeof page.nextCursor.value === "number"
      ? encodeCatalogueCursor(page.nextCursor)
      : null;

  return {
    // The RPC does not return MRP; one read adds it so cards show "% off".
    items: await attachListingExtras(supabase, page.items ?? []),
    nextCursor,
    total: Number(page.total ?? 0),
    similar: page.similar === true,
  };
}

export type CatalogueCategory = {
  id: string;
  name: string;
  slug: string;
  imagePath: string | null;
  productCount: number;
};

export async function getCatalogueCategories(
  supabase: SupabaseClient,
  storeId?: string | null,
): Promise<CatalogueCategory[]> {
  const { data } = await supabase
    .from("categories")
    .select("id, name, slug, image_path")
    .eq("is_active", true)
    .order("sort_order")
    .order("name");

  const rows = (data ?? []) as {
    id: string;
    name: string;
    slug: string;
    image_path: string | null;
  }[];
  const counts = await getCategoryProductCounts(
    supabase,
    rows.map((row) => row.id),
    storeId,
  );

  const soldOut = await countOutOfStock(supabase, storeId);

  return [
    ...rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      imagePath: row.image_path,
      productCount: counts[row.id] ?? 0,
    })),
    ...(soldOut > 0
      ? [{ id: OUT_OF_STOCK.id, name: OUT_OF_STOCK.name, slug: OUT_OF_STOCK.slug, imagePath: OUT_OF_STOCK.image_path, productCount: soldOut }]
      : []),
  ];
}

// ---------------------------------------------------------------------------
// Product listing with search + filter + sort + pagination
// ---------------------------------------------------------------------------

export type ProductSort =
  | "relevance"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "moq_asc";

export type ProductListParams = {
  query?: string;
  categorySlug?: string;
  sort?: ProductSort;
  minPrice?: number;
  maxPrice?: number;
  minMoq?: number;
  maxMoq?: number;
  negotiable?: boolean;
  sampleAvailable?: boolean;
  page?: number;
  perPage?: number;
  /** Restrict the listing to products belonging to this store. */
  storeId?: string;
  /**
   * Search-by-image candidate products, most visually similar first. Constrains
   * the listing to this set — it is a candidate pool, never a bypass of the
   * other filters or the approved / not-hidden condition below. The `relevance`
   * sort means "in the order given" rather than "newest".
   */
  imageProductIds?: string[];
};

export async function getProducts(supabase: SupabaseClient, params: ProductListParams) {
  try {
    if (params.categorySlug === OUT_OF_STOCK.slug) {
      const page = await queryProducts(supabase, params, false);
      // Every shop has this category; Package cards show prices with GST.
      return { ...page, products: await attachListingExtras(supabase, page.products as (typeof page.products[number] & { id: string })[]) };
    }
    return await queryProducts(supabase, params, true);
  } catch (error) {
    // Older databases can serve newest-first until the category ranks migration runs.
    if (params.categorySlug && (error as { code?: string })?.code === "42703") {
      return queryProducts(supabase, params, false);
    }
    throw error;
  }
}

async function queryProducts(supabase: SupabaseClient, params: ProductListParams, useRanks: boolean) {
  const {
    query,
    categorySlug,
    sort = "relevance",
    minPrice,
    maxPrice,
    minMoq,
    maxMoq,
    negotiable,
    sampleAvailable,
    page = 1,
    perPage = 24,
    imageProductIds,
    storeId,
  } = params;
  const from = (page - 1) * perPage;
  const to = from + perPage - 1;
  const soldOut = categorySlug === OUT_OF_STOCK.slug;

  // Image search ranks by visual distance, so when it is active "relevance"
  // means "in the order the caller supplied" rather than "newest first".
  const similarityRank = imageProductIds
    ? new Map(imageProductIds.map((id, index) => [id, index]))
    : null;
  const rankedIds = imageProductIds?.length ? [...imageProductIds] : null;

  // Build the base filtered query (without sorting/pagination yet).
  let qb = supabase
    .from("products")
    .select(
      "id, title, unit, moq, mrp, is_out_of_stock, stock_qty, store:store_id(slug), is_winning, is_hot_selling, negotiable, supplier_id, category:category_id(name, slug), images:product_images(path, sort)",
      { count: "exact" },
    )
    .eq("status", "approved")
    .eq("is_hidden", false)
    .eq("is_out_of_stock", soldOut);

  if (storeId) {
    qb = qb.eq("store_id", storeId);
  }

  // An .eq("id") per candidate would be an OR chain; .in() is a single
  // membership test, so the candidate set can only ever narrow the listing.
  if (similarityRank) {
    qb = qb.in("id", rankedIds!);
  }

  // Trim and skip empty queries — textSearch with "" matches everything but
  // wastes a GIN index scan and can produce surprising results.
  const trimmedQuery = query?.trim() ?? "";
  if (trimmedQuery) {
    qb = qb.textSearch("title", trimmedQuery, { type: "websearch" });
  }

  let rankColumn: string | undefined;
  if (categorySlug && !soldOut) {
    const { data: cat } = await supabase
      .from("categories")
      .select("id")
      .eq("slug", categorySlug)
      .eq("is_active", true)
      .maybeSingle();

    if (cat) {
      qb = qb.or(inEitherCategory([cat.id as string]));
      if (useRanks && sort === "relevance" && !trimmedQuery) rankColumn = categoryRankColumn(cat.id as string);
    }
  }

  if (minMoq != null) {
    qb = qb.gte("moq", minMoq);
  }
  if (maxMoq != null) {
    qb = qb.lte("moq", maxMoq);
  }
  if (negotiable) {
    qb = qb.eq("negotiable", true);
  }
  if (sampleAvailable) {
    qb = qb.eq("sample_available", true);
  }

  // Price filtering and sorting require the storefront_prices view.
  // We handle price sorts with a 3-query approach:
  //   1. Get matching product IDs (with all filters applied)
  //   2. Get prices for those IDs, ordered by customer_price
  //   3. Fetch full product data for the paginated IDs
  const needsPriceSort = sort === "price_asc" || sort === "price_desc";
  const needsPriceFilter = minPrice != null || maxPrice != null;

  if (needsPriceSort || needsPriceFilter) {
    // Step 1: Get matching product IDs (no pagination yet, bounded so a
    // broad filter cannot pull the whole table into memory / URL).
    const { data: idRows } = await qb.order("id").limit(1000);

    const allIds = (idRows ?? []).map((r) => r.id as string);

    if (allIds.length === 0) {
      return { products: [], total: 0, page, perPage, totalPages: 0 };
    }

    // Step 2: Get prices for those IDs in bounded chunks — a single
    // `.in()` with 1k+ IDs risks URL length / 414 and slow plans.
    // Chunks are independent reads, so they run concurrently.
    const priceById = new Map<string, number>();
    const chunks: string[][] = [];
    for (let i = 0; i < allIds.length; i += 200) {
      chunks.push(allIds.slice(i, i + 200));
    }
    const chunkResults = await Promise.all(
      chunks.map((chunk) => {
        let priceQb = supabase
          .from("storefront_prices")
          .select("product_id, customer_price")
          .in("product_id", chunk);

        if (minPrice != null) {
          priceQb = priceQb.gte("customer_price", minPrice);
        }
        if (maxPrice != null) {
          priceQb = priceQb.lte("customer_price", maxPrice);
        }
        return priceQb;
      }),
    );
    for (const { data: priceRows } of chunkResults) {
      for (const r of (priceRows ?? []) as { product_id: string; customer_price: number }[]) {
        priceById.set(r.product_id as string, Number(r.customer_price));
      }
    }
    const priceMap = priceById;

    // Filter IDs by price range.
    const filteredIds = allIds.filter((id) => {
      const price = priceMap.get(id);
      if (price == null) return false;
      if (minPrice != null && price < minPrice) return false;
      if (maxPrice != null && price > maxPrice) return false;
      return true;
    });

    // Sort by price if needed.
    if (needsPriceSort) {
      const ascending = sort === "price_asc";
      filteredIds.sort((a, b) => {
        const pa = priceMap.get(a) ?? 0;
        const pb = priceMap.get(b) ?? 0;
        return ascending ? pa - pb : pb - pa;
      });
    } else if (similarityRank) {
      // Price was only a filter here, so restore visual-similarity order —
      // the .order("id") above would otherwise have reshuffled the candidates.
      filteredIds.sort((a, b) => (similarityRank.get(a) ?? 0) - (similarityRank.get(b) ?? 0));
    }

    const total = filteredIds.length;
    const totalPages = Math.ceil(total / perPage);
    const pageIds = filteredIds.slice(from, to + 1);

    if (pageIds.length === 0) {
      return { products: [], total, page, perPage, totalPages };
    }

    // Step 3: Fetch full product data for the paginated IDs.
    const { data: rows } = await supabase
      .from("products")
      .select(
        "id, title, unit, moq, mrp, is_out_of_stock, stock_qty, store:store_id(slug), is_winning, is_hot_selling, negotiable, supplier_id, category:category_id(name, slug), images:product_images(path, sort)",
      )
      .eq("status", "approved")
      .eq("is_hidden", false)
      .in("id", pageIds);

    // Maintain the price-sorted order.
    const rowMap = new Map((rows ?? []).map((r) => [r.id as string, r]));
    const orderedRows = pageIds
      .map((id) => rowMap.get(id))
      .filter((r): r is NonNullable<typeof r> => r != null);

    const [supplierMap, fullPriceMap] = await Promise.all([
      fetchSupplierMap(
        supabase,
        orderedRows.map((p) => p.supplier_id as string),
      ),
      fetchCustomerPriceMap(
        supabase,
        orderedRows.map((p) => p.id as string),
      ),
    ]);

    return {
      products: orderedRows.map((p) => ({
        ...p,
        supplier: supplierMap.get(p.supplier_id as string) ?? null,
        store: shopOf(p),
        pricing: fullPriceMap.get(p.id as string) ?? null,
      })),
      total,
      page,
      perPage,
      totalPages,
    };
  }

  // Image search with the default sort: the candidate pool is already small and
  // bounded, and its order is a visual ranking PostgREST cannot express, so page
  // and order are applied here instead of in the query. Mirrors the three-step
  // approach the price path already takes.
  if (similarityRank) {
    const { data, count } = await qb.order("id");
    const rows = data ?? [];

    const ranked = rows
      .filter((row) => similarityRank.has(row.id as string))
      .sort(
        (a, b) =>
          (similarityRank.get(a.id as string) ?? 0) - (similarityRank.get(b.id as string) ?? 0),
      );

    const pageRows = ranked.slice(from, to + 1);
    const [supplierMap, priceMap] = await Promise.all([
      fetchSupplierMap(
        supabase,
        pageRows.map((p) => p.supplier_id as string),
      ),
      fetchCustomerPriceMap(
        supabase,
        pageRows.map((p) => p.id as string),
      ),
    ]);

    return {
      products: pageRows.map((p) => ({
        ...p,
        supplier: supplierMap.get(p.supplier_id as string) ?? null,
        store: shopOf(p),
        pricing: priceMap.get(p.id as string) ?? null,
      })),
      total: count ?? ranked.length,
      page,
      perPage,
      totalPages: Math.ceil((count ?? ranked.length) / perPage),
    };
  }

  // Non-price sorts: single query with server-side ordering.
  if (sort === "moq_asc") {
    qb = qb.order("moq", { ascending: true });
  }
  if (rankColumn) qb = qb.order(rankColumn, { ascending: true, nullsFirst: false });
  // Newest first (also the tiebreak for MOQ). Imports add many products in
  // the same instant, so `id` keeps the order stable across pages.
  qb = qb.order("listed_at", { ascending: false }).order("id", { ascending: false });

  qb = qb.range(from, to);

  const { data, count, error } = await qb;
  if (error) throw error;

  const rows = data ?? [];
  const [supplierMap, priceMap] = await Promise.all([
    fetchSupplierMap(
      supabase,
      rows.map((p) => p.supplier_id as string),
    ),
    fetchCustomerPriceMap(
      supabase,
      rows.map((p) => p.id as string),
    ),
  ]);

  return {
    products: rows.map((p) => ({
      ...p,
      supplier: supplierMap.get(p.supplier_id as string) ?? null,
      store: shopOf(p),
      pricing: priceMap.get(p.id as string) ?? null,
    })),
    total: count ?? 0,
    page,
    perPage,
    totalPages: Math.ceil((count ?? 0) / perPage),
  };
}

// ---------------------------------------------------------------------------
// Single product detail
// ---------------------------------------------------------------------------

export const PRODUCT_DETAIL_COLUMNS = `
        id, title, description, brand, seller_sku, hsn_code, unit,
        moq, stock_qty, negotiable, is_winning, is_hot_selling,
        sample_available, lead_time_days, gst_rate,
        attributes, certifications, packaging_details, warranty_return,
        carton_units, carton_dimensions, carton_weight_kg,
        youtube_url, youtube_id, created_at, supplier_id, store_id, source_product_id,
        seo_title, seo_description, seo_image_path,
        category:category_id(id, name, slug),
        images:product_images(id, path, sort, alt),
        variants:product_variants(id, label, attrs, seller_sku, moq, stock_qty, sort)
      `;

export async function getProduct(supabase: SupabaseClient, productId: string) {
  const { data } = await supabase
    .from("products")
    .select(PRODUCT_DETAIL_COLUMNS)
    .eq("id", productId)
    .eq("status", "approved")
    .eq("is_hidden", false)
    .maybeSingle();

  if (!data) return null;

  const [supplierMap, priceMap, mrpResult, stockResult, storeResult] = await Promise.all([
    fetchSupplierMap(supabase, [data.supplier_id as string]),
    fetchCustomerPriceMap(supabase, [data.id as string]),
    // Separate read so a database without the `mrp` column yet (migration
    // 20261111000000 not applied) still renders the product, just without
    // the strike-through price.
    supabase.from("products").select("mrp").eq("id", productId).maybeSingle(),
    // Same pattern for the stock toggle (migration 20261114000000).
    supabase.from("products").select("is_out_of_stock").eq("id", productId).maybeSingle(),
    // Store slug via the FK, tolerant like the reads above (store_id needs
    // migration 20261114000000's grant).
    supabase.from("products").select("store:store_id(slug)").eq("id", productId).maybeSingle(),
  ]);

  return {
    ...data,
    mrp: mrpResult.error ? null : ((mrpResult.data?.mrp as number | null) ?? null),
    is_out_of_stock: stockResult.error
      ? false
      : Boolean((stockResult.data as { is_out_of_stock?: boolean } | null)?.is_out_of_stock),
    store_slug: storeResult.error
      ? null
      : ((storeResult.data as { store?: { slug?: string } | null } | null)?.store?.slug ?? null),
    supplier: supplierMap.get(data.supplier_id as string) ?? null,
    pricing: priceMap.get(data.id as string) ?? null,
  };
}

// ---------------------------------------------------------------------------
// Category by slug
// ---------------------------------------------------------------------------

export async function getCategoryBySlug(supabase: SupabaseClient, slug: string) {
  if (slug === OUT_OF_STOCK.slug) return OUT_OF_STOCK;
  const { data: category } = await supabase
    .from("categories")
    .select("id, name, slug, image_path")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  return category ?? null;
}

// ---------------------------------------------------------------------------
// Mega-menu categories: active categories with images + product counts.
// ---------------------------------------------------------------------------

export type MegaMenuCategoryData = {
  id: string;
  name: string;
  slug: string;
  image_path: string | null;
  product_count: number;
};

export async function getMegaMenuCategories(
  supabase: SupabaseClient,
  storeId?: string | null,
): Promise<MegaMenuCategoryData[]> {
  const { data: categories } = await supabase
    .from("categories")
    .select("id, name, slug, image_path")
    .eq("is_active", true)
    .order("sort_order")
    .order("name");

  const rows =
    (categories ?? []) as {
      id: string;
      name: string;
      slug: string;
      image_path: string | null;
    }[];
  if (rows.length === 0) return [];

  const counts = await getCategoryProductCounts(
    supabase,
    rows.map((category) => category.id),
    storeId,
  );

  const soldOut = await countOutOfStock(supabase, storeId);

  return [
    ...rows.map((category) => ({ ...category, product_count: counts[category.id] ?? 0 })),
    ...(soldOut > 0 ? [{ ...OUT_OF_STOCK, product_count: soldOut }] : []),
  ];
}

// ---------------------------------------------------------------------------
// Category product counts (used by homepage)
// ---------------------------------------------------------------------------

export async function getCategoryProductCounts(
  supabase: SupabaseClient,
  categoryIds: string[],
  /** One shop's counts; without it, every open shop together. */
  storeId?: string | null,
): Promise<Record<string, number>> {
  if (categoryIds.length === 0) return {};

  const { data } = storeId
    ? await supabase
        .from("category_store_product_counts")
        .select("category_id, product_count")
        .eq("store_id", storeId)
        .in("category_id", categoryIds)
    : await supabase
        .from("category_product_counts")
        .select("category_id, product_count")
        .in("category_id", categoryIds);

  const counts: Record<string, number> = {};
  for (const row of (data ?? []) as { category_id: string; product_count: number }[]) {
    counts[row.category_id] = row.product_count;
  }
  return counts;
}

/** One shop's sold-out products, shown as a category of their own. */
async function countOutOfStock(supabase: SupabaseClient, storeId?: string | null): Promise<number> {
  if (!storeId) return 0;
  const { count, error } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("status", "approved")
    .eq("is_hidden", false)
    .eq("is_out_of_stock", true)
    .eq("store_id", storeId);
  if (error) console.error("countOutOfStock failed:", error.code);
  return count ?? 0;
}

export async function getCategoryProductCount(
  supabase: SupabaseClient,
  categoryId: string,
  storeId?: string | null,
): Promise<number> {
  if (categoryId === OUT_OF_STOCK.id) return countOutOfStock(supabase, storeId);
  if (storeId) {
    // One shop's count (the view counts every open shop together).
    const { count } = await supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("status", "approved")
      .eq("is_hidden", false)
      .eq("is_out_of_stock", false)
      .eq("store_id", storeId)
      .or(inEitherCategory([categoryId]));
    return count ?? 0;
  }
  const { data } = await supabase
    .from("category_product_counts")
    .select("product_count")
    .eq("category_id", categoryId)
    .maybeSingle();
  return (data as { product_count?: number } | null)?.product_count ?? 0;
}

// ---------------------------------------------------------------------------
// Homepage banners (hero carousel + promo strip)
// ---------------------------------------------------------------------------

export async function getHomeBanners(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("home_banners")
    .select("id, slot, title, subtitle, link_url, image_path")
    .eq("is_active", true)
    .order("sort_order")
    .order("created_at");

  return data ?? [];
}

// ---------------------------------------------------------------------------
// Source From India: real supplier locations grouped by state
// ---------------------------------------------------------------------------

export async function getSourceRegions(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("storefront_suppliers")
    .select("city, state")
    .limit(200);

  const regions: { state: string; cities: string[] }[] = [];
  const stateMap = new Map<string, Set<string>>();
  for (const row of (data ?? []) as { city: string | null; state: string | null }[]) {
    if (!row.state || !row.city) continue;
    if (!stateMap.has(row.state)) stateMap.set(row.state, new Set());
    stateMap.get(row.state)!.add(row.city);
  }
  for (const [state, cities] of stateMap) {
    regions.push({ state, cities: [...cities].slice(0, 6) });
  }
  regions.sort((a, b) => b.cities.length - a.cities.length);
  return regions.slice(0, 8);
}

// ---------------------------------------------------------------------------
// Featured suppliers (for homepage)
// ---------------------------------------------------------------------------

export async function getFeaturedSuppliers(supabase: SupabaseClient) {
  const { data: suppliers } = await supabase
    .from("storefront_suppliers")
    .select("id, business_name, city, state, logo_path")
    .order("created_at", { ascending: false })
    .limit(6);

  if (!suppliers || suppliers.length === 0) return [];

  // Get up to 3 product images per supplier from the projection view.
  const supplierIds = suppliers.map((s) => s.id as string);
  const { data: featured } = await supabase
    .from("supplier_featured_images")
    .select("supplier_id, image_path")
    .in("supplier_id", supplierIds)
    .limit(18);

  const imagesBySupplier: Record<string, string[]> = {};
  for (const row of (featured ?? []) as {
    supplier_id: string;
    image_path: string;
  }[]) {
    if ((imagesBySupplier[row.supplier_id]?.length ?? 0) < 3) {
      (imagesBySupplier[row.supplier_id] ??= []).push(row.image_path);
    }
  }

  return suppliers.map((s) => ({
    ...s,
    product_images: imagesBySupplier[s.id as string] ?? [],
  }));
}

// ---------------------------------------------------------------------------
// Related products (same category, topped up with the newest others)
// ---------------------------------------------------------------------------

export const RELATED_LIMIT = 20;

export async function getRelatedProducts(
  supabase: SupabaseClient,
  categoryId: string,
  excludeProductId: string,
  /** The product's own shop: related products never cross Core and Select. */
  storeId?: string | null,
  /** Package only: all its products share one category, so kind and size decide. */
  packageTitle?: string | null,
) {
  const select =
    "id, title, unit, moq, mrp, is_out_of_stock, stock_qty, store:store_id(slug), is_winning, is_hot_selling, supplier_id, images:product_images(path, sort)";
  if (packageTitle && storeId) {
    // shortcut: the API returns at most 1,000 rows; page this when the store has more products.
    const { data: titles } = await supabase
      .from("products")
      .select("id, title")
      .eq("status", "approved")
      .eq("is_hidden", false)
      .eq("is_out_of_stock", false)
      .eq("store_id", storeId)
      .neq("id", excludeProductId)
      .order("listed_at", { ascending: false });
    const ids = closestProducts(packageTitle, (titles ?? []) as { id: string; title: string }[])
      .slice(0, RELATED_LIMIT)
      .map((p) => p.id);
    const [{ data: rows }, prices] = await Promise.all([
      supabase.from("products").select(select).in("id", ids),
      fetchCustomerPriceMap(supabase, ids),
    ]);
    const cards = (rows ?? [])
      .map((p) => ({ ...p, id: p.id as string, supplier: null, pricing: prices.get(p.id as string) ?? null }))
      .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    return attachListingExtras(supabase, cards);
  }
  const { data } = await supabase
    .from("products")
    .select(select)
    .eq("status", "approved")
    .eq("is_hidden", false)
    .eq("is_out_of_stock", false)
    .or(inEitherCategory([categoryId]))
    .neq("id", excludeProductId)
    .match(storeId ? { store_id: storeId } : {})
    .order("listed_at", { ascending: false })
    .limit(RELATED_LIMIT);

  let rows = data ?? [];
  // Small categories: fill the section with the newest other products.
  if (rows.length < RELATED_LIMIT) {
    const seen = [excludeProductId, ...rows.map((p) => p.id as string)];
    const { data: more } = await supabase
      .from("products")
      .select(select)
      .eq("status", "approved")
      .eq("is_hidden", false)
      .eq("is_out_of_stock", false)
      .not("id", "in", `(${seen.join(",")})`)
      .match(storeId ? { store_id: storeId } : {})
      .order("listed_at", { ascending: false })
      .limit(RELATED_LIMIT - rows.length);
    rows = rows.concat(more ?? []);
  }
  const [supplierMap, priceMap] = await Promise.all([
    fetchSupplierMap(
      supabase,
      rows.map((p) => p.supplier_id as string),
    ),
    fetchCustomerPriceMap(
      supabase,
      rows.map((p) => p.id as string),
    ),
  ]);

  return rows.map((p) => ({
    ...p,
    supplier: supplierMap.get(p.supplier_id as string) ?? null,
    store: shopOf(p),
    pricing: priceMap.get(p.id as string) ?? null,
  }));
}