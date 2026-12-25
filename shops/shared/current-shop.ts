import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { unstable_cache } from "next/cache";
import { createClient as createPublicClient } from "@supabase/supabase-js";
import { STORE_COOKIE_NAME } from "@/lib/store-context-types";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { SHOPS, SHOP_SLUGS, type ShopHome, type ShopSlug, isShopSlug } from "@/shops/shared/slugs";

export { SHOP_SLUGS, type ShopSlug, isShopSlug };

/** The shop a visitor is browsing: Core or Select (each its own catalogue, cart and orders). */
export type ShopStore = {
  id: string;
  slug: ShopSlug;
  name: string;
  /** Cart minimum, the same number checkout enforces (stores.min_order_value). */
  minOrderValue: number;
  /** Where "Home" goes in this shop. */
  homeHref: ShopHome;
  /** Open to everyone; a closed shop is seen only by its preview accounts. */
  open: boolean;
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
      .select("id, slug, name, min_order_value, storefront_open")
      .in("slug", [...SHOP_SLUGS])
      .eq("status", "active");
    return ((data ?? []) as { id: string; slug: ShopSlug; name: string; min_order_value: number | string; storefront_open: boolean }[]).map(
      (row) => ({
        id: row.id,
        slug: row.slug,
        name: row.slug === "ecom-package" ? "Direct2Hub Package" : row.name,
        minOrderValue: Number(row.min_order_value),
        homeHref: SHOPS[row.slug].home,
        open: row.storefront_open === true,
      }),
    );
  },
  ["shop-stores-v3"],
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
 * Can the signed-in person see this shop? Open shops: everyone. A closed shop
 * (Select while it is being tested): only its preview accounts. The database
 * enforces the same rule; this only decides what the site offers.
 */
export const canSeeShop = cache(async (storeId: string): Promise<boolean> => {
  const store = (await getShopStores()).find((s) => s.id === storeId);
  if (!store) return false;
  if (store.open) return true;
  const supabase = await createClient();
  if (!(await getAuthUser(supabase))) return false;
  const { data, error } = await supabase.rpc("can_preview_store", { p_store_id: storeId });
  if (error) console.error("can_preview_store failed:", error.code);
  return data === true;
});

/** The other shops this person can see (their carts are kept apart). */
export async function getOtherShops(storeId: string): Promise<ShopStore[]> {
  const others = (await getShopStores()).filter((s) => s.id !== storeId);
  const visible = await Promise.all(others.map((s) => canSeeShop(s.id)));
  return others.filter((_, i) => visible[i]);
}

/** canSeeShop by slug; false when the shop does not exist (or the store list is unavailable). */
export async function canSeeShopSlug(slug: ShopSlug): Promise<boolean> {
  const store = (await getShopStores()).find((s) => s.slug === slug);
  return store ? canSeeShop(store.id) : false;
}

/**
 * For a closed shop the person may preview: their own signed-in client, so
 * reads skip the shared cache (which only ever holds what visitors may see).
 * null for open shops and everyone else.
 */
export const previewClientFor = cache(async (storeId: string | null | undefined) => {
  if (!storeId) return null;
  const store = (await getShopStores()).find((s) => s.id === storeId);
  if (!store || store.open) return null;
  return (await canSeeShop(storeId)) ? await createClient() : null;
});

/** Closed shops (ids), for the product-page preview fallback. */
export async function getClosedShopIds(): Promise<string[]> {
  return (await getShopStores()).filter((s) => !s.open).map((s) => s.id);
}

/**
 * The shop this request is in. Opening `/core` or `/select` sets it (proxy.ts);
 * every other page, the cart and checkout follow it. Never trusted beyond
 * choosing between the two open shops.
 */
export const getShopStore = cache(async (): Promise<ShopStore> => {
  const store = await getShopStoreBySlug((await cookies()).get(STORE_COOKIE_NAME)?.value);
  // A closed shop's cookie means nothing to someone who may not see it.
  if (!store.open && !(await canSeeShop(store.id))) return getShopStoreBySlug("d2h-core");
  return store;
});
