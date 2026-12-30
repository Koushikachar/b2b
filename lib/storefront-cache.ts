import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import {
  attachListingExtras,
  getCatalogueCategories,
  getCataloguePage,
  getCategoryBySlug,
  getCategoryProductCount,
  getFeaturedSuppliers,
  getFlaggedPage,
  getFlaggedProducts,
  getHomeBanners,
  getHomeCategories,
  getHomeProducts,
  getHotSellingProducts,
  getMegaMenuCategories,
  getNavigationCategories,
  getProduct,
  getProducts,
  getRecommendedProducts,
  getWinningProducts,
  getRelatedProducts,
  getSourceRegions,
  type ProductListParams,
  type ShowcaseFlag,
} from "./storefront";
import {
  catalogueFiltersKey,
  type CatalogueFilters,
} from "./catalogue";
import { SHOWCASE_BATCH } from "./showcase";
import { PRICE_LIMITS, priceBand, type PriceLimit, type PromoEvent } from "./promotions";
import { getClosedShopIds, previewClientFor } from "@/shops/shared/current-shop";

/**
 * A closed shop (Select while in testing) is invisible to the shared cache,
 * which reads as a visitor. Its preview accounts get their own signed-in
 * client instead (uncached); everyone else gets null and the cache.
 */
async function previewClient(storeId: string | null | undefined): Promise<AnyClient | null> {
  const client = await previewClientFor(storeId);
  return client ? (client as unknown as AnyClient) : null;
}

/**
 * Cookie-less public client for cached catalog reads. `lib/supabase/server.ts`
 * uses `cookies()` which opts every caller out of the Data Cache, so cached
 * wrappers build their own anon client internally. RLS still applies.
 */
function makePublicClient() {
  return createAnonClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

type AnyClient = Parameters<typeof getNavigationCategories>[0];

function normalizeProductParams(params: ProductListParams): ProductListParams {
  return {
    query: params.query?.trim() || undefined,
    categorySlug: params.categorySlug?.trim().toLowerCase() || undefined,
    sort: params.sort ?? "relevance",
    minPrice: params.minPrice,
    maxPrice: params.maxPrice,
    minMoq: params.minMoq,
    maxMoq: params.maxMoq,
    negotiable: params.negotiable,
    sampleAvailable: params.sampleAvailable,
    page: params.page ?? 1,
    perPage: params.perPage ?? 24,
    // imageProductIds intentionally excluded from the stable key helper below —
    // callers bypass the cache when it is present (unique per upload).
    imageProductIds: params.imageProductIds,
    storeId: params.storeId,
  };
}

function stableParamsKey(params: ProductListParams): string {
  const n = normalizeProductParams(params);
  const { imageProductIds: _omit, ...rest } = n;
  void _omit;
  return JSON.stringify(rest);
}

export const getCachedNavigationCategories = cache(
  unstable_cache(
    async () => getNavigationCategories(makePublicClient() as unknown as AnyClient),
    ["nav-categories"],
    { revalidate: 3600, tags: ["categories", "nav"] },
  ),
);

export type ActiveCategory = { id: string; name: string; slug: string };

/**
 * Active categories in display order, for category pickers and the bulk
 * importers (which ran this query per page / per 10-product batch). Shared
 * across users; refreshed when an admin edits a category (lib/admin/
 * categories.ts revalidates "categories"), else hourly.
 */
export const getCachedActiveCategories = cache(
  unstable_cache(
    async (): Promise<ActiveCategory[]> => {
      const { data, error } = await makePublicClient()
        .from("categories")
        .select("id, name, slug")
        .eq("is_active", true)
        .order("sort_order");
      if (error) throw new Error(`Active categories query failed: ${error.message}`);
      return (data ?? []) as ActiveCategory[];
    },
    ["active-categories"],
    { revalidate: 3600, tags: ["categories"] },
  ),
);

const cachedHomeCategories = unstable_cache(
  async (storeId?: string | null) => getHomeCategories(makePublicClient() as unknown as AnyClient, storeId),
  ["home-categories"],
  { revalidate: 600, tags: ["categories", "home", "products"] },
);
export async function getCachedHomeCategories(storeId?: string | null) {
  const preview = await previewClient(storeId);
  return preview ? getHomeCategories(preview, storeId) : cachedHomeCategories(storeId);
}

const cachedMegaMenuCategories = unstable_cache(
  async (storeId?: string | null) => getMegaMenuCategories(makePublicClient() as unknown as AnyClient, storeId),
  ["mega-menu-categories"],
  { revalidate: 600, tags: ["categories", "home", "products"] },
);
export const getCachedMegaMenuCategories = cache(async (storeId?: string | null) => {
  const preview = await previewClient(storeId);
  return preview ? getMegaMenuCategories(preview, storeId) : cachedMegaMenuCategories(storeId);
});

/** Newest listings of one store (null = all stores); the arg is part of the key. */
const cachedHomeProducts = unstable_cache(
  async (storeId: string | null = null) =>
    getHomeProducts(makePublicClient() as unknown as AnyClient, storeId),
  ["home-products"],
  { revalidate: 120, tags: ["products", "prices", "home"] },
);
export async function getCachedHomeProducts(storeId: string | null = null) {
  const preview = await previewClient(storeId);
  return preview ? getHomeProducts(preview, storeId) : cachedHomeProducts(storeId);
}

/** A home showcase row (winning / hot selling) for one store; `page` for "View all". */
export async function getCachedFlaggedProducts(flag: ShowcaseFlag, storeId: string | null, limit: number, page = 1) {
  const preview = await previewClient(storeId);
  if (preview) return getFlaggedProducts(preview, flag, limit, storeId, (page - 1) * limit);
  const client = makePublicClient() as unknown as AnyClient;
  return unstable_cache(
    async () => getFlaggedProducts(client, flag, limit, storeId, (page - 1) * limit),
    ["flagged-products", flag, storeId ?? "all", String(limit), String(page)],
    { revalidate: 120, tags: ["products", "prices", "home"] },
  )();
}

// Range and count come from one query. Every catalogue edit, reordering too, clears
// all pages at once ("products"), so they never mix two orders after an edit; stock
// changes that arrive from outside the site show within a minute.
const cachedShowcasePage = unstable_cache(
  async (flag: ShowcaseFlag, storeId: string, limit: number, page: number) =>
    getFlaggedPage(makePublicClient() as unknown as AnyClient, flag, limit, storeId, (page - 1) * limit),
  ["showcase-page"],
  { revalidate: 60, tags: ["products", "prices", "home"] },
);
export async function getShowcasePage(flag: ShowcaseFlag, storeId: string, limit: number, page: number) {
  const preview = await previewClient(storeId);
  return preview
    ? getFlaggedPage(preview, flag, limit, storeId, (page - 1) * limit)
    : cachedShowcasePage(flag, storeId, limit, page);
}

export async function getCachedWinningProducts(storeId?: string | null) {
  const client = makePublicClient() as unknown as AnyClient;
  const key = storeId ? `select-winning-products:${storeId}` : "select-winning-products";
  return unstable_cache(
    async () => getWinningProducts(client, 4, storeId),
    [key],
    { revalidate: 120, tags: ["products", "prices", "home"] },
  )();
}

export async function getCachedHotSellingProducts(storeId?: string | null) {
  const client = makePublicClient() as unknown as AnyClient;
  const key = storeId ? `select-hot-selling-products:${storeId}` : "select-hot-selling-products";
  return unstable_cache(
    async () => getHotSellingProducts(client, 4, storeId),
    [key],
    { revalidate: 120, tags: ["products", "prices", "home"] },
  )();
}

/**
 * Recommended products are derived from a buyer's interest categories, then
 * cached by the category set itself (not by user), so many buyers share the
 * same cached slice. Guests fall through to the newest products.
 */
export async function getCachedRecommendedProducts(
  categoryIds: string[],
  storeId: string | null = null,
  limit = 8,
) {
  const normalized = [...new Set(categoryIds)].sort()
  const preview = await previewClient(storeId)
  if (preview) return getRecommendedProducts(preview, normalized, limit, storeId)
  const key = normalized.join(",") || "all"
  return unstable_cache(
    async () =>
      getRecommendedProducts(
        makePublicClient() as unknown as AnyClient,
        normalized,
        limit,
        storeId,
      ),
    ["recommended", key, storeId ?? "all-stores", String(limit)],
    { revalidate: 120, tags: ["products", "prices", "home"] },
  )()
}

export const getCachedHomeBanners = cache(unstable_cache(
  async () => getHomeBanners(makePublicClient() as unknown as AnyClient),
  ["home-banners"],
  { revalidate: 300, tags: ["banners", "home"] },
));

export const getCachedSourceRegions = unstable_cache(
  async () => getSourceRegions(makePublicClient() as unknown as AnyClient),
  ["source-regions"],
  { revalidate: 3600, tags: ["suppliers", "home"] },
);

export const getCachedFeaturedSuppliers = unstable_cache(
  async () => getFeaturedSuppliers(makePublicClient() as unknown as AnyClient),
  ["featured-suppliers"],
  { revalidate: 600, tags: ["suppliers", "home"] },
);

const cachedProduct = unstable_cache(
  async (productId: string) =>
    getProduct(makePublicClient() as unknown as AnyClient, productId),
  ["product"],
  { revalidate: 180, tags: ["products"] },
);
/** A product as visitors see it; a closed shop's product only for its preview accounts. */
export const getCachedProduct = cache(async (productId: string) => {
  const product = await cachedProduct(productId);
  if (product) return product;
  for (const storeId of await getClosedShopIds()) {
    const preview = await previewClient(storeId);
    if (preview) return getProduct(preview, productId);
  }
  // Left out of production builds.
  if (process.env.NODE_ENV === "development") return (await import("@/shops/package/local-preview")).previewProduct(productId);
  return null;
});

const cachedRelatedProducts = unstable_cache(
  async (categoryId: string, excludeId: string, storeId?: string | null, packageTitle?: string | null) =>
    getRelatedProducts(makePublicClient() as unknown as AnyClient, categoryId, excludeId, storeId, packageTitle),
  ["related-20"],
  { revalidate: 120, tags: ["products"] },
);
export async function getCachedRelatedProducts(
  categoryId: string,
  excludeId: string,
  storeId?: string | null,
  packageTitle?: string | null,
) {
  const preview = await previewClient(storeId);
  return preview
    ? getRelatedProducts(preview, categoryId, excludeId, storeId, packageTitle)
    : cachedRelatedProducts(categoryId, excludeId, storeId, packageTitle);
}

const cachedCatalogueCategories = unstable_cache(
  async (storeId?: string | null) => getCatalogueCategories(makePublicClient() as unknown as AnyClient, storeId),
  ["catalogue-categories"],
  { revalidate: 600, tags: ["categories", "products", "catalogue"] },
);
export async function getCachedCatalogueCategories(storeId?: string | null) {
  const preview = await previewClient(storeId);
  return preview ? getCatalogueCategories(preview, storeId) : cachedCatalogueCategories(storeId);
}

/**
 * First page of the shared catalogue. Deeper pages are loaded by a server
 * action (never cached), and image-search candidate sets are unique per upload,
 * so they bypass the cache entirely.
 */
export async function getCachedCataloguePage(
  filters: CatalogueFilters,
  storeId?: string | null,
) {
  const preview = await previewClient(storeId);
  if (preview) return getCataloguePage(preview, filters, null, storeId);
  if (filters.imageToken) {
    return getCataloguePage(
      makePublicClient() as unknown as AnyClient,
      filters,
      null,
      storeId,
    );
  }

  const key = catalogueFiltersKey(filters) + (storeId ? `:store:${storeId}` : "");
  const tags = ["products", "prices", "catalogue"];
  if (filters.categorySlug) tags.push(`category:${filters.categorySlug}`);
  if (storeId) tags.push(`store:${storeId}`);

  return unstable_cache(
    async () =>
      getCataloguePage(makePublicClient() as unknown as AnyClient, filters, null, storeId),
    ["catalogue", key],
    { revalidate: 60, tags },
  )();
}

export const getCachedCategoryBySlug = cache(
  unstable_cache(
    async (slug: string) =>
      getCategoryBySlug(makePublicClient() as unknown as AnyClient, slug.toLowerCase()),
    ["category"],
    { revalidate: 600, tags: ["categories"] },
  ),
);

const cachedCategoryProductCount = unstable_cache(
  async (categoryId: string, storeId?: string | null) =>
    getCategoryProductCount(makePublicClient() as unknown as AnyClient, categoryId, storeId),
  ["category-count"],
  { revalidate: 300, tags: ["categories", "products"] },
);
export const getCachedCategoryProductCount = cache(async (categoryId: string, storeId?: string | null) => {
  const preview = await previewClient(storeId);
  return preview ? getCategoryProductCount(preview, categoryId, storeId) : cachedCategoryProductCount(categoryId, storeId);
});

async function getProductsUncached(params: ProductListParams) {
  return getProducts(makePublicClient() as unknown as AnyClient, normalizeProductParams(params));
}

/**
 * Cached product listing. Image-search candidate pools (`imageProductIds`) are
 * unique per upload so they bypass the cache to avoid an unbounded key space.
 * Deep pages (>7, beyond the rendered pagination window) also bypass.
 */
export async function getCachedProducts(params: ProductListParams) {
  const normalized = normalizeProductParams(params);
  const preview = await previewClient(normalized.storeId);
  if (preview) return getProducts(preview, normalized);
  if (normalized.imageProductIds?.length) {
    return getProductsUncached(normalized);
  }
  if ((normalized.page ?? 1) > 7) {
    return getProductsUncached(normalized);
  }
  const key = stableParamsKey(normalized);
  const tags = ["products", "prices"];
  if (normalized.categorySlug) tags.push(`category:${normalized.categorySlug}`);
  const cached = unstable_cache(
    async () => getProductsUncached(normalized),
    ["products", key],
    { revalidate: 60, tags },
  );
  return cached();
}

// ---------------------------------------------------------------------------
// D2H Select promotional sliders + festival events
// ---------------------------------------------------------------------------

const PRICE_SHORTCUT_IMAGES = 2;

/** A store's id by slug, cached (stores rarely change). */
export const getCachedStoreId = unstable_cache(
  async (slug: string): Promise<string | null> => {
    const { data: store } = await makePublicClient()
      .from("stores")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    return (store?.id as string | undefined) ?? null;
  },
  ["store-id-by-slug"],
  { revalidate: 3600, tags: ["stores"] },
);

/**
 * D2H Select's store id: deals (Under ₹X, Winning, Hot selling) only ever
 * show Select products. D2H Core and Select are separate stores, so there is
 * no fallback to other stores' products.
 */
export function getCachedDealsStoreId(): Promise<string | null> {
  return getCachedStoreId("d2h-select");
}

/**
 * Everything the Select slider row needs in one cached call: winning,
 * hot-selling and the four "Under ₹X" buckets. All six reads run in parallel
 * and share one cache entry, so the slider costs a single cache lookup.
 */
async function promoCollections(client: AnyClient, storeId: string | null) {
  {
    const [rawWinning, rawHotSelling, ...rawUnder] = await Promise.all([
      getWinningProducts(client, SHOWCASE_BATCH, storeId),
      getHotSellingProducts(client, SHOWCASE_BATCH, storeId),
      ...PRICE_LIMITS.map(async (limit) => {
        const list = (band: { minPrice?: number; maxPrice: number }) =>
          getProducts(client, normalizeProductParams({
            ...band,
            perPage: PRICE_SHORTCUT_IMAGES,
            sort: "newest",
            storeId: storeId ?? undefined,
          })).then((page) => page.products);
        // Own band first (Under ₹29 = above ₹9); whole "≤ X" range only if empty.
        const band = priceBand(limit);
        const inBand = await list(band);
        return inBand.length > 0 || band.minPrice == null ? inBand : list({ maxPrice: limit });
      }),
    ]);
    // One extra read for MRP + stock across all six rows, then split back.
    const sizes = [rawWinning.length, rawHotSelling.length, ...rawUnder.map((row) => row.length)];
    const extras = await attachListingExtras(client, [rawWinning, rawHotSelling, ...rawUnder].flat());
    const rows: (typeof extras)[] = [];
    let offset = 0;
    for (const size of sizes) {
      rows.push(extras.slice(offset, offset + size));
      offset += size;
    }
    const [winning, hotSelling, ...under] = rows;
    return {
      winning,
      hotSelling,
      under: Object.fromEntries(
        PRICE_LIMITS.map((limit, index) => [limit, under[index] ?? []]),
      ) as Record<PriceLimit, (typeof under)[number]>,
    };
  }
}

const cachedPromoCollections = unstable_cache(
  async (storeId: string | null = null) =>
    promoCollections(makePublicClient() as unknown as AnyClient, storeId),
  ["select-promo-collections-v3"],
  { revalidate: 120, tags: ["products", "prices", "home"] },
);
export async function getCachedPromoCollections(storeId: string | null = null) {
  const preview = await previewClient(storeId);
  return preview ? promoCollections(preview, storeId) : cachedPromoCollections(storeId);
}

type PromoEventRow = {
  key: string;
  theme: PromoEvent["theme"];
  title: string;
  starts_at: string;
  ends_at: string;
  max_reward: number;
};

/** Events that have not ended yet; callers check the live window at render. */
export const getCachedPromoEvents = unstable_cache(
  async (): Promise<PromoEvent[]> => {
    const { data, error } = await makePublicClient()
      .from("promo_events")
      .select("key, theme, title, starts_at, ends_at, max_reward")
      .gte("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(5);
    if (error) {
      console.error("getCachedPromoEvents failed:", error.code, error.message);
      return [];
    }
    return ((data ?? []) as PromoEventRow[]).map((row) => ({
      key: row.key,
      theme: row.theme,
      title: row.title,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      maxReward: Number(row.max_reward),
    }));
  },
  ["promo-events"],
  { revalidate: 300, tags: ["promo-events"] },
);

// ---------------------------------------------------------------------------
// Supplier directory (/suppliers)
// ---------------------------------------------------------------------------

export type DirectorySupplier = {
  id: string;
  business_name: string;
  city: string | null;
  state: string | null;
  logo_path: string | null;
  created_at: string;
  /** null when the directory view is not migrated yet (count unknown). */
  product_count: number | null;
  category_names: string[];
};

/**
 * Every verified supplier with live product counts, in one cached read.
 * Search / state filter / sort run in memory on this list (a few hundred rows),
 * so changing filters never costs another database round trip.
 */
export const getCachedSupplierDirectory = unstable_cache(
  async (): Promise<DirectorySupplier[]> => {
    const client = makePublicClient();
    const { data, error } = await client
      .from("storefront_supplier_directory")
      .select("id, business_name, city, state, logo_path, created_at, product_count, category_names")
      // A supplier without products has nothing to show visitors or Google.
      .gt("product_count", 0)
      .limit(1000);

    if (!error) {
      return ((data ?? []) as DirectorySupplier[]).map((row) => ({
        ...row,
        product_count: Number(row.product_count ?? 0),
        category_names: row.category_names ?? [],
      }));
    }

    // Directory view not migrated yet: fall back to the base supplier view.
    console.error("getCachedSupplierDirectory failed:", error.code, error.message);
    const fallback = await client
      .from("storefront_suppliers")
      .select("id, business_name, city, state, logo_path, created_at")
      .limit(1000);
    return ((fallback.data ?? []) as Omit<DirectorySupplier, "product_count" | "category_names">[]).map(
      (row) => ({ ...row, product_count: null, category_names: [] }),
    );
  },
  ["supplier-directory"],
  { revalidate: 600, tags: ["suppliers", "products"] },
);
