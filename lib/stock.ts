import { sellsSelectStock } from "@/shops/shared/slugs"

/** Sold-out products live in one category of their own and in no other list (owner, 2026-12-28). */
export const OUT_OF_STOCK = { id: "out-of-stock", slug: "out-of-stock", name: "Out of stock", image_path: "out-of-stock/empty-box.jpg" }

export type StockNote = { label: string; low: boolean }

/** Select and Dropship: how the partner's stock count is shown. No count known: nothing is shown. */
export function stockNote(product: {
  stock_qty?: number | null
  store?: { slug: string } | null
  is_out_of_stock?: boolean | null
}): StockNote | null {
  const qty = Number(product.stock_qty ?? 0)
  if (!sellsSelectStock(product.store?.slug) || product.is_out_of_stock || qty <= 0) return null
  if (qty > 100) return { label: "100+ in stock", low: false }
  return qty >= 50 ? { label: `${qty} in stock`, low: false } : { label: `Only ${qty} left`, low: true }
}
