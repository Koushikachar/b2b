import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { unstable_cache } from "next/cache";
import { createClient as createPublicClient } from "@supabase/supabase-js";
import { STORE_COOKIE_NAME } from "@/lib/store-context-types";
import { SHOP_SLUGS, type ShopSlug, isShopSlug } from "@/lib/shop-slugs";

export { SHOP_SLUGS, type ShopSlug, isShopSlug };

/** The shop a visitor is browsing: Core or Select (each its own catalogue, cart and orders). */
export type ShopStore = {
  id: string;
  slug: ShopSlug;
  name: string;
  /** Cart minimum, the same number checkout enforces (stores.min_order_value). */
  minOrderValue: number;
  /** Where "Home" goes in this shop. */
  homeHref: "/" | "/select";
};

const getShopStores = unstable_cache(
  async (): Promise<ShopStore[]> => {
    const supabase = createPublicClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data } = await supabase
      .from("stores")
      .select("id, slug, name, min_order_value")
      .in("slug", [...SHOP_SLUGS])
      .eq("status", "active");
    return ((data ?? []) as { id: string; slug: ShopSlug; name: string; min_order_value: number | string }[]).map(
      (row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        minOrderValue: Number(row.min_order_value),
        homeHref: row.slug === "d2h-select" ? "/select" : "/",
      }),
    );
  },
  ["shop-stores"],
  { revalidate: 600, tags: ["stores"] },
);

/** A shop by slug (Core when it isn't one of the shops). */
export async function getShopStoreBySlug(slug: string | null | undefined): Promise<ShopStore> {
  const stores = await getShopStores();
  const wanted = isShopSlug(slug) ? slug : "d2h-core";
  const store = stores.find((s) => s.slug === wanted) ?? stores.find((s) => s.slug === "d2h-core");
  if (!store) throw new Error("The Core store is missing");
  return store;
}

/** The shop a product or order belongs to (Core when unknown). */
export async function getShopStoreById(storeId: string | null | undefined): Promise<ShopStore> {
  const stores = await getShopStores();
  return stores.find((s) => s.id === storeId) ?? (await getShopStoreBySlug("d2h-core"));
}

/**
 * The shop this request is in. Opening `/` or `/select` sets it (proxy.ts);
 * every other page, the cart and checkout follow it. Never trusted beyond
 * choosing between the two open shops.
 */
export const getShopStore = cache(async (): Promise<ShopStore> => {
  return getShopStoreBySlug((await cookies()).get(STORE_COOKIE_NAME)?.value);
});
