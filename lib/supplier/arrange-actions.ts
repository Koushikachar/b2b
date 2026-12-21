"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { refreshCatalogue } from "@/lib/supplier/catalogue-cache";
import { getSupplierContext } from "@/lib/auth/guard";
import { publicTransformedImageUrl } from "@/lib/storage";
import { allRows, productLabel, productSearchFilter } from "@/lib/supplier/arrange-products";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";

export type ArrangeResult = { ok: boolean; message: string };

const idsSchema = z.array(z.string().uuid()).min(1);

/**
 * Save the order of a supplier's Winning or Hot Selling products. The RPC runs
 * as the caller, so only their own products can be ranked.
 */
export async function saveShowcaseOrder(flag: "winning" | "hot_selling", ids: string[]): Promise<ArrangeResult> {
  if (flag !== "winning" && flag !== "hot_selling") return { ok: false, message: "Unknown list." };
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, message: "Nothing to save." };

  const supabase = await createClient();
  if (!(await getAuthUser(supabase))) return { ok: false, message: "Sign in again to continue." };

  const { error } = await supabase.rpc("set_showcase_order", { p_flag: flag, p_ids: parsed.data });
  if (error) {
    console.error("set_showcase_order failed:", error.code);
    return { ok: false, message: "Couldn't save the order. Try again." };
  }
  refreshCatalogue();
  return { ok: true, message: "Order saved. The home page shows it now." };
}

/** Save the site-wide category order (admins and the Core store only; the RPC checks). */
export async function saveCategoryOrder(ids: string[]): Promise<ArrangeResult> {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, message: "Nothing to save." };

  const supabase = await createClient();
  if (!(await getAuthUser(supabase))) return { ok: false, message: "Sign in again to continue." };

  const { error } = await supabase.rpc("set_category_order", { p_ids: parsed.data });
  if (error) {
    console.error("set_category_order failed:", error.code);
    return {
      ok: false,
      message: error.code === "42501" ? "Only the Core store can arrange categories." : "Couldn't save the order. Try again.",
    };
  }
  refreshCatalogue();
  updateTag("nav");
  return { ok: true, message: "Category order saved." };
}

const SHOWCASE_COLUMNS = {
  winning: { flag: "is_winning", rank: "winning_rank" },
  hot_selling: { flag: "is_hot_selling", rank: "hot_rank" },
} as const;

export type ShowcaseCandidate = { id: string; label: string; imageUrl: string | null };

/** The signed-in supplier's company and the dashboard's active store, or null. */
async function supplierCompany() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  const ctx = user ? await getSupplierContext(supabase, user.id) : null;
  if (!ctx) return null;
  const { store } = await getDashboardStore();
  // Each shop (Core, Select) has its own home page lists.
  return store ? { supabase, companyId: ctx.companyId, storeId: store.id } : null;
}

/**
 * Arrange → "Add products": the supplier's live products whose title or SKU matches,
 * to add to Winning or Hot Selling. Max 20 results.
 */
export async function searchShowcaseCandidates(query: string): Promise<ShowcaseCandidate[]> {
  const term = String(query ?? "").trim().slice(0, 80);
  const company = await supplierCompany();
  if (!company) return [];

  let request = company.supabase
    .from("products")
    .select("id, title, seller_sku, images:product_images(path, sort)")
    .eq("supplier_id", company.companyId)
    .eq("store_id", company.storeId)
    .eq("status", "approved")
    .eq("is_hidden", false)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(20);
  if (term) request = request.or(productSearchFilter(term));
  const { data, error } = await request;
  if (error) {
    console.error("searchShowcaseCandidates failed:", error.code);
    return [];
  }
  return ((data ?? []) as { id: string; title: string; seller_sku: string | null; images: { path: string; sort: number }[] | null }[]).map((row) => {
    const cover = [...(row.images ?? [])].sort((a, b) => a.sort - b.sort)[0];
    return {
      id: row.id,
      label: productLabel(row),
      imageUrl: cover ? publicTransformedImageUrl("product_images", cover.path, { width: 80, height: 80 }) : null,
    };
  });
}

/**
 * Add a product to (or remove it from) the home page Winning / Hot Selling
 * list. Only the supplier's own products; a removed product loses its place.
 */
async function setShowcaseMembership(
  list: "winning" | "hot_selling",
  productId: string,
  on: boolean,
): Promise<ArrangeResult> {
  const columns = SHOWCASE_COLUMNS[list];
  if (!columns || !z.string().uuid().safeParse(productId).success) return { ok: false, message: "Unknown product." };
  const company = await supplierCompany();
  if (!company) return { ok: false, message: "Sign in again to continue." };

  const { data, error } = await company.supabase
    .from("products")
    .update({ [columns.flag]: on, [columns.rank]: null })
    .eq("id", productId)
    .eq("supplier_id", company.companyId)
    .eq("store_id", company.storeId)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("setShowcaseMembership failed:", error.code);
    return { ok: false, message: "Couldn't update the list. Try again." };
  }

  if (on) {
    // A new product goes to the end: save the list's current order (as the
    // home page shows it) with this product appended. Unranked products would
    // otherwise sort newest-first and put it at the top.
    const listed = await allRows((from, to) => company.supabase
      .from("products")
      .select("id")
      .eq("supplier_id", company.companyId)
      .eq("store_id", company.storeId)
      .eq(columns.flag, true)
      .neq("id", productId)
      .order(columns.rank, { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to));
    const ids = [...listed.map((row) => row.id), productId];
    const { error: rankError } = await company.supabase.rpc("set_showcase_order", { p_flag: list, p_ids: ids });
    if (rankError) console.error("set_showcase_order after add failed:", rankError.code);
  }
  refreshCatalogue();
  return { ok: true, message: on ? "Added at the end of the list." : "Removed from the home page." };
}

/** Arrange → Add: put a product on the Winning / Hot Selling list. */
export async function addToShowcase(list: "winning" | "hot_selling", productId: string): Promise<ArrangeResult> {
  return setShowcaseMembership(list, productId, true);
}

/** Arrange → Remove: take a product off the Winning / Hot Selling list. */
export async function removeFromShowcase(list: "winning" | "hot_selling", productId: string): Promise<ArrangeResult> {
  return setShowcaseMembership(list, productId, false);
}

export async function saveCategoryProducts(categoryId: string, storeId: string, ids: string[]): Promise<ArrangeResult> {
  const company = await supplierCompany();
  if (!company || company.storeId !== storeId || !z.string().uuid().safeParse(categoryId).success || !idsSchema.safeParse(ids).success) {
    return { ok: false, message: "Reload the category and try again." };
  }
  const { error } = await company.supabase.rpc("set_category_product_order", {
    p_category_id: categoryId, p_supplier_id: company.companyId, p_store_id: storeId, p_ids: ids,
  });
  if (error) return { ok: false, message: "Could not save. Reload the category and try again." };
  refreshCatalogue();
  return { ok: true, message: "Category product order saved." };
}
