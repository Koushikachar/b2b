"use server";

import { getSessionUser } from "@/lib/auth/session";
import { getCheckoutPreview } from "@/lib/buyer/checkout-queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getShopStore } from "@/shops/shared/current-shop";

/**
 * Remembers that this customer opened the checkout, with what they saw there (Dashboard →
 * Checkouts). Coming back within a day without ordering updates the same record. Best effort:
 * a failure never disturbs the checkout.
 */
export async function recordCheckoutStart(): Promise<void> {
  // A local copy of the site uses the live database.
  if (process.env.NODE_ENV === "development") return;
  try {
    const supabase = await createClient();
    const user = await getSessionUser(supabase);
    if (!user) return;
    const shop = await getShopStore();
    const { groups } = await getCheckoutPreview(supabase, user.id, shop);
    // Customers cannot write this table; the buyer and the cart come from the session above.
    const admin = createAdminClient();
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    for (const group of groups) {
      const items = group.lines.map((line) => ({
        product_id: line.productId, title: line.title, quantity: line.quantity, total: line.lineTotal,
      }));
      const { data: last, error } = await admin
        .from("checkout_starts")
        .select("id, started_at")
        .eq("buyer_id", user.id)
        .eq("store_id", shop.id)
        .eq("supplier_id", group.supplierId)
        .gte("updated_at", dayAgo)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      const { count } = last
        ? await admin.from("orders").select("id", { count: "exact", head: true }).eq("buyer_id", user.id).eq("store_id", shop.id).gte("created_at", last.started_at)
        : { count: null };
      const saved = last && !count
        ? await admin.from("checkout_starts").update({ items, updated_at: new Date().toISOString() }).eq("id", last.id)
        : await admin.from("checkout_starts").insert({ buyer_id: user.id, store_id: shop.id, supplier_id: group.supplierId, items });
      if (saved.error) throw saved.error;
    }
  } catch (error) {
    console.error("recordCheckoutStart failed:", (error as Error).message);
  }
}
