"use server";

import { requireUser, getVerifiedSupplierId } from "@/lib/auth/guard";
import { refreshCatalogue } from "@/lib/supplier/catalogue-cache";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { PRODUCT_IMPORT_XLSX_MAX_BYTES } from "@/lib/supplier/product-import-sheet";
import { readWorkbookTable } from "@/lib/supplier/product-import-xlsx";
import { planStockUpdate, readStockTable, type StockProduct } from "@/lib/supplier/stock-list";

export type StockListState = { ok: boolean; message: string };

const PAGE = 1000;
const BATCH = 500;

/** Sets Select's stock from the partner's stock list, matched by SKU. */
export async function uploadStockList(_prev: StockListState, formData: FormData): Promise<StockListState> {
  const fail = (message: string) => ({ ok: false, message });
  const { supabase, user } = await requireUser();
  const supplierId = await getVerifiedSupplierId(supabase, user.id);
  if (!supplierId) return fail("Only suppliers can update stock.");
  const { store } = await getDashboardStore();
  if (store?.slug !== "d2h-select") return fail("Stock lists are for D2H Select. Switch to Select first.");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Choose the Excel file first.");
  if (file.size > PRODUCT_IMPORT_XLSX_MAX_BYTES) return fail("That file is too large.");
  const table = await readWorkbookTable(await file.arrayBuffer());
  const rows = table && readStockTable(table);
  if (!rows) return fail("This must be an Excel file with an “Item Name” (or SKU) column and a “Current Stock” column.");
  if (rows.length === 0) return fail("There are no products in this file.");

  const products: StockProduct[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("products")
      .select("id, seller_sku, stock_qty, is_out_of_stock")
      .eq("supplier_id", supplierId)
      .eq("store_id", store.id)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) {
      console.error("Stock list products query failed:", error.code);
      return fail("Could not read your products. Try again.");
    }
    products.push(...((data ?? []) as StockProduct[]));
    if ((data ?? []).length < PAGE) break;
  }

  const plan = planStockUpdate(products, rows);
  if (plan.matched === 0) return fail("No SKU in this file matches a Select product. Nothing was changed.");
  let updated = 0;
  for (let i = 0; i < plan.changes.length; i += BATCH) {
    const { data, error } = await supabase.rpc("set_select_stock", { p_rows: plan.changes.slice(i, i + BATCH) });
    if (error) {
      console.error("set_select_stock failed:", error.code);
      if (updated > 0) refreshCatalogue();
      return fail(`Stopped after ${updated} products. Upload the same file again to finish.`);
    }
    updated += Number(data ?? 0);
  }
  refreshCatalogue();

  const n = (count: number) => count.toLocaleString("en-IN");
  return {
    ok: true,
    message: [
      `${n(plan.matched)} products matched, ${n(updated)} changed.`,
      plan.soldOut > 0 ? `${n(plan.soldOut)} are not in the list and are out of stock.` : "",
      plan.partial
        ? "More than half of your products are missing from this file, so none of those were marked out of stock. Export the full list, without a search."
        : "",
      plan.notInList > 0 ? `${n(plan.notInList)} products were not found in the list and stay as they were.` : "",
    ].filter(Boolean).join(" "),
  };
}
