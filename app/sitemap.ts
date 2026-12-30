import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/site";
import { productPath } from "@/shops/shared/slugs";
import { SHOWCASES, type ShowcaseKind } from "@/lib/showcase";
import { UNDER_TILE_PRICES } from "@/lib/admin/banner-slots";
import { PRICE_LIMITS } from "@/lib/promotions";
import { getPackageTiles } from "@/shops/package/home";
import { getShopStoreBySlug } from "@/shops/shared/current-shop";

const absolute = (path: string) => `${SITE_URL}${path}`;

// The database API returns at most 1,000 rows per read, whatever limit is asked for.
const PAGE_SIZE = 1000;

type ProductRow = { id: string; updated_at: string | null; store?: { slug: string } | null };

/** Every product a visitor can open. Closed shops stay out: row level security hides them. */
async function allProducts(supabase: Awaited<ReturnType<typeof createClient>>): Promise<ProductRow[]> {
  const rows: ProductRow[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from("products")
      .select("id, updated_at, store:store_id(slug)")
      .eq("status", "approved")
      .eq("is_hidden", false)
      // Dropship copies point search engines to the Select product.
      .is("source_product_id", null)
      .order("id")
      .range(rows.length, rows.length + PAGE_SIZE - 1);
    // A short list would tell Google that the missing products are gone.
    if (error) throw new Error(`Sitemap products failed: ${error.message}`);
    rows.push(...(data as unknown as ProductRow[]));
    if (data.length < PAGE_SIZE) return rows;
  }
}

/** Package's pages, once that shop is open to everyone. */
async function packagePaths(): Promise<string[]> {
  const shop = await getShopStoreBySlug("ecom-package");
  if (shop.slug !== "ecom-package" || !shop.open) return [];
  const { categories, industries } = await getPackageTiles();
  const tiles = [...categories, ...industries].flatMap((tile) => tile.link_url?.startsWith("/package?q=") ? [tile.link_url] : []);
  return ["/package", "/package/find-my-size", "/package/customise-your-box", ...new Set(tiles)];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = await createClient();
  const now = new Date();

  const [products, packagePages, { data: categories }, { data: suppliers }] = await Promise.all([
    allProducts(supabase),
    packagePaths(),
    supabase.from("categories").select("slug").eq("is_active", true).limit(500),
    supabase.from("storefront_supplier_directory").select("id").gt("product_count", 0).limit(1000),
  ]);

  return [
    { url: absolute("/select"), lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: absolute("/select/products"), lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: absolute("/core/products"), lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: absolute("/categories"), lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: absolute("/faq"), changeFrequency: "monthly" as const, priority: 0.6 },
    ...["/core", "/stores", "/stores/d2h-core", "/stores/d2h-select", "/suppliers", "/services"].map((path) => ({
      url: absolute(path),
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    // Winning / Hot Selling, the Under ₹ price pages, and Package when it is open.
    ...[
      ...(Object.keys(SHOWCASES) as ShowcaseKind[]).map((kind) => `/collections/${kind}`),
      ...UNDER_TILE_PRICES.map((price) => `/under/${price}`),
      ...(Object.keys(SHOWCASES) as ShowcaseKind[]).map((kind) => `/select/${kind}`),
      ...PRICE_LIMITS.map((price) => `/select/under/${price}`),
      ...packagePages,
    ].map((path) => ({
      url: absolute(path),
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...["/about", "/contact", "/privacy", "/terms"].map((path) => ({
      url: absolute(path),
      changeFrequency: "yearly" as const,
      priority: 0.2,
    })),
    ...((categories ?? []) as { slug: string }[]).map((category) => ({
      url: absolute(`/category/${category.slug}`),
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...products.map((product) => ({
      url: absolute(productPath(product.store?.slug, product.id)),
      // Real edit date, so crawlers re-fetch only products that changed.
      lastModified: product.updated_at ? new Date(product.updated_at) : now,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...((suppliers ?? []) as { id: string }[]).map((supplier) => ({
      url: absolute(`/store/${supplier.id}`),
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
  ];
}
