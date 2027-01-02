// Carts that have not become an order yet: who, what and for how much (Dashboard → Carts).
import type { SupabaseClient } from "@supabase/supabase-js";
import { priceForQuantity } from "@/lib/buyer/cart";
import type { CustomerPrices } from "@/lib/pricing";
import { fetchCustomerPriceMap } from "@/lib/storefront";
import { EPHEMERAL_SESSION_LIKE } from "@/lib/storefront/session-cookie";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { allCustomers } from "@/lib/supplier/interest-analytics";
import { isCustomerVisit, mergeVisitors } from "@/lib/supplier/visitors";

export type CartRow = {
  line_id: string;
  buyer_id: string;
  product_id: string;
  variant_id: string | null;
  title: string;
  variant_label: string | null;
  sku: string | null;
  quantity: number;
  added_at: string;
  marketing: boolean;
  in_stock: boolean;
};

export type OpenCart = {
  /** Unique in its list: a customer can start several checkouts. */
  key: string;
  buyerId: string;
  /** Their page in Audience. */
  customerId: string | null;
  name: string | null;
  phone: string | null;
  city: string | null;
  /** They allow messages about products and offers. */
  marketing: boolean;
  items: { productId: string; title: string; sku: string | null; quantity: number; total: number; inStock: boolean; /** Its first photo, in product_images. */ image: string | null }[];
  /** Products price without GST, at today's prices. */
  value: number;
  /** The part that counts for the shop's minimum order: products that can still be ordered. */
  orderable: number;
  /** Checkouts only: the order it became, or null when none came within a day. */
  orderReference?: string | null;
  /** Last time they added or changed something. */
  updatedAt: string;
};

type Customer = { id: string; buyer_id: string | null; name: string; phone: string | null; city: string | null };

const round = (value: number) => Math.round(value * 100) / 100;

/** Cart lines to one cart per customer, newest first. */
export function groupCarts(rows: CartRow[], prices: Map<string, CustomerPrices>, customers: Customer[], images = new Map<string, string>()): OpenCart[] {
  const known = new Map(customers.flatMap((c) => (c.buyer_id ? [[c.buyer_id, c] as const] : [])));
  const carts = new Map<string, OpenCart>();
  for (const row of rows) {
    const customer = known.get(row.buyer_id);
    const cart = carts.get(row.buyer_id) ?? {
      key: row.buyer_id, buyerId: row.buyer_id, customerId: customer?.id ?? null, name: customer?.name || null, phone: customer?.phone || null, city: customer?.city || null,
      marketing: row.marketing, items: [], value: 0, orderable: 0, updatedAt: row.added_at,
    };
    const total = round((priceForQuantity(prices.get(row.product_id) ?? null, row.variant_id, row.quantity) ?? 0) * row.quantity);
    cart.items.push({
      productId: row.product_id, title: row.variant_label ? `${row.title} — ${row.variant_label}` : row.title, sku: row.sku, quantity: row.quantity, total, inStock: row.in_stock,
      image: images.get(row.product_id) ?? null,
    });
    cart.value = round(cart.value + total);
    if (row.in_stock) cart.orderable = round(cart.orderable + total);
    if (row.added_at > cart.updatedAt) cart.updatedAt = row.added_at;
    carts.set(row.buyer_id, cart);
  }
  return [...carts.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Photo, SKU and whether it can be ordered now, by product; a list without them is still worth showing. */
export async function productFacts(supabase: SupabaseClient, allIds: string[]): Promise<Map<string, { title: string; image: string | null; sku: string | null; inStock: boolean }>> {
  const ids = [...new Set(allIds)];
  const batches = Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) => ids.slice(i * 150, (i + 1) * 150));
  return new Map((await Promise.all(batches.map((batch) => readFacts(supabase, batch)))).flat());
}

async function readFacts(supabase: SupabaseClient, ids: string[]) {
  const { data, error } = await supabase
    .from("products")
    .select("id, title, seller_sku, status, is_hidden, is_out_of_stock, images:product_images(path)")
    .in("id", ids)
    .order("sort", { referencedTable: "images" })
    .limit(1, { referencedTable: "images" });
  if (error) console.error("Product photos failed:", error.message);
  return (data ?? []).map((row) => [row.id as string, {
    title: row.title as string, image: (row.images[0]?.path as string | undefined) ?? null, sku: row.seller_sku as string | null,
    inStock: row.status === "approved" && !row.is_hidden && !row.is_out_of_stock,
  }] as const);
}

/** Open carts of one shop whose owner last touched them between `from` and `to`. */
export async function getOpenCarts(supabase: SupabaseClient, supplierId: string, storeId: string, from: Date | null, to: Date): Promise<OpenCart[]> {
  const rows = await fetchAllRows<CartRow>("Open carts", (offset, limit) =>
    supabase.rpc("platform_carts", { p_company: supplierId, p_store: storeId }).order("line_id").range(offset, limit),
  );
  if (rows.length === 0) return [];
  const ids = [...new Set(rows.map((row) => row.product_id))];
  const batches = Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) => ids.slice(i * 150, (i + 1) * 150));
  const [customers, prices, facts] = await Promise.all([
    allCustomers(supabase, supplierId),
    Promise.all(batches.map((batch) => fetchCustomerPriceMap(supabase, batch))),
    productFacts(supabase, ids),
  ]);
  // The whole cart counts when its newest change falls in the period.
  return groupCarts(rows, new Map(prices.flatMap((map) => [...map])), customers, new Map([...facts].flatMap(([id, fact]) => (fact.image ? [[id, fact.image] as const] : [])))).filter((cart) => {
    const at = new Date(cart.updatedAt);
    return at < to && (!from || at >= from);
  });
}

/** Checkouts opened by the team's own accounts: left out of every number, but said on the page. */
export async function countTeamCheckouts(supabase: SupabaseClient, supplierId: string, storeId: string, from: Date | null, to: Date): Promise<number> {
  let query = supabase
    .rpc("platform_checkouts", { p_company: supplierId, p_store: storeId }, { head: true, count: "exact" })
    .eq("team", true)
    .lt("updated_at", to.toISOString());
  if (from) query = query.gte("updated_at", from.toISOString());
  const { count, error } = await query;
  if (error) console.error("Team checkouts failed:", error.message);
  return count ?? 0;
}

type CheckoutRow = {
  id: string;
  buyer_id: string;
  items: { product_id: string; title: string; quantity: number; total: number }[];
  started_at: string;
  updated_at: string;
  marketing: boolean;
  order_reference: string | null;
};

/** Checkouts opened in one shop, newest first, with the products and prices of that moment. Recorded from 2 Jan 2027. */
export async function getCheckouts(supabase: SupabaseClient, supplierId: string, storeId: string, from: Date | null, to: Date): Promise<OpenCart[]> {
  const rows = await fetchAllRows<CheckoutRow>("Checkouts", (offset, limit) => {
    let query = supabase
      .rpc("platform_checkouts", { p_company: supplierId, p_store: storeId })
      .eq("team", false)
      .lt("updated_at", to.toISOString())
      .order("updated_at", { ascending: false })
      .order("id")
      .range(offset, limit);
    if (from) query = query.gte("updated_at", from.toISOString());
    return query;
  });
  if (rows.length === 0) return [];
  const [customers, facts] = await Promise.all([
    allCustomers(supabase, supplierId),
    productFacts(supabase, rows.flatMap((row) => row.items.map((item) => item.product_id))),
  ]);
  const known = new Map((customers as Customer[]).flatMap((c) => (c.buyer_id ? [[c.buyer_id, c] as const] : [])));
  return rows.map((row) => {
    const customer = known.get(row.buyer_id);
    const value = round(row.items.reduce((sum, item) => sum + item.total, 0));
    return {
      key: row.id, buyerId: row.buyer_id, customerId: customer?.id ?? null, name: customer?.name || null, phone: customer?.phone || null, city: customer?.city || null,
      marketing: row.marketing, value, orderable: value, updatedAt: row.updated_at, orderReference: row.order_reference,
      items: row.items.map((item) => {
        const fact = facts.get(item.product_id);
        return { productId: item.product_id, title: item.title, sku: fact?.sku ?? null, quantity: item.quantity, total: item.total, inStock: fact?.inStock ?? false, image: fact?.image ?? null };
      }),
    };
  });
}

/** Guests who added to cart and have not logged in: nobody knows their name or number. */
export async function countGuestCarts(supabase: SupabaseClient, supplierId: string, storeId: string, from: Date | null, to: Date): Promise<number> {
  const rows = await fetchAllRows<{ session_id: string; buyer_id: string | null }>("Guest carts", (offset, limit) => {
    let query = supabase
      .from("storefront_events")
      .select("session_id, buyer_id")
      .eq("supplier_id", supplierId)
      .eq("store_id", storeId)
      .eq("event", "cart")
      .not("session_id", "like", EPHEMERAL_SESSION_LIKE)
      .is("excluded_as", null)
      .lt("created_at", to.toISOString())
      .order("id")
      .range(offset, limit);
    if (from) query = query.gte("created_at", from.toISOString());
    return query;
  });
  return new Set(mergeVisitors(rows)[0].map((row) => row.session_id).filter((id) => !isCustomerVisit(id))).size;
}
