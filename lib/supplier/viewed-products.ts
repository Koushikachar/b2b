// Which products people look at and put in their cart (Dashboard → Analytics → Most viewed).
import type { SupabaseClient } from "@supabase/supabase-js";
import { EPHEMERAL_SESSION_LIKE } from "@/lib/storefront/session-cookie";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { resolveRangeBounds, type DashboardRange } from "@/lib/supplier/analytics";
import { productFacts } from "@/lib/supplier/open-carts";
import { mergeVisitors } from "@/lib/supplier/visitors";

type ProductEvent = { product_id: string; session_id: string; buyer_id: string | null; event: string };

export type ProductInterest = {
  productId: string;
  views: number;
  /** One person counts once, however often they looked. */
  viewers: number;
  /** Times it was added to a cart. */
  adds: number;
  adders: number;
};

export type ViewedProduct = ProductInterest & { title: string; sku: string | null; image: string | null; inStock: boolean };

/** Most viewed first; products only added to cart (from a list, without opening them) follow. */
export function countInterest(events: ProductEvent[]): ProductInterest[] {
  const products = new Map<string, { views: number; adds: number; viewers: Set<string>; adders: Set<string> }>();
  for (const event of mergeVisitors(events)[0]) {
    const product = products.get(event.product_id) ?? { views: 0, adds: 0, viewers: new Set(), adders: new Set() };
    if (event.event === "view") {
      product.views += 1;
      product.viewers.add(event.session_id);
    } else {
      product.adds += 1;
      product.adders.add(event.session_id);
    }
    products.set(event.product_id, product);
  }
  return [...products]
    .map(([productId, p]) => ({ productId, views: p.views, viewers: p.viewers.size, adds: p.adds, adders: p.adders.size }))
    .sort((a, b) => b.views - a.views || b.adds - a.adds || a.productId.localeCompare(b.productId));
}

/** Customers and guests only: the team and tests are left out, as on the Traffic page. */
export async function getProductInterest(supabase: SupabaseClient, supplierId: string, range: DashboardRange, storeId: string): Promise<ProductInterest[]> {
  const { from, to } = resolveRangeBounds(range);
  const events = await fetchAllRows<ProductEvent>("Product views", (offset, limit) => {
    let query = supabase
      .from("storefront_events")
      .select("product_id, session_id, buyer_id, event")
      .eq("supplier_id", supplierId)
      .eq("store_id", storeId)
      .in("event", ["view", "cart"])
      .not("product_id", "is", null)
      .not("session_id", "like", EPHEMERAL_SESSION_LIKE)
      .is("excluded_as", null)
      .lt("created_at", to.toISOString())
      .order("id")
      .range(offset, limit);
    if (from) query = query.gte("created_at", from.toISOString());
    return query;
  });
  return countInterest(events);
}

export async function getViewedProducts(supabase: SupabaseClient, supplierId: string, range: DashboardRange, storeId: string): Promise<ViewedProduct[]> {
  const list = await getProductInterest(supabase, supplierId, range, storeId);
  const facts = await productFacts(supabase, list.map((p) => p.productId));
  return list.map((p) => ({ ...p, ...(facts.get(p.productId) ?? { title: "Product not found", sku: null, image: null, inStock: false }) }));
}
