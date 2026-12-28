// Reads the partner's "Stock list" Excel (Item Name = full SKU, SKU Code =
// short number, Current Stock) and works out what changes in Select.

export type StockRow = { sku: string; qty: number }
export type StockProduct = { id: string; seller_sku: string; stock_qty: number; is_out_of_stock: boolean }

const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ")
const SKU_HEADERS = ["item name", "sku", "seller sku", "sku code"]
const STOCK_HEADERS = ["current stock", "stock", "stock qty", "quantity"]

/** Table cells to rows, or null when the SKU or stock column is missing. */
export function readStockTable(table: string[][]): StockRow[] | null {
  const headers = (table[0] ?? []).map(norm)
  const find = (names: string[]) => names.map((name) => headers.indexOf(name)).find((i) => i >= 0)
  const sku = find(SKU_HEADERS)
  const stock = find(STOCK_HEADERS)
  if (sku === undefined || stock === undefined) return null
  return table.slice(1).flatMap((cells) => {
    const code = (cells[sku] ?? "").trim().toUpperCase()
    const text = (cells[stock] ?? "").replaceAll(",", "").trim()
    const qty = text ? Number(text) : NaN
    return code && Number.isFinite(qty) ? [{ sku: code, qty: Math.min(Math.max(Math.floor(qty), 0), 100_000_000) }] : []
  })
}

/** Our SKU was cut at the old limit of 30, later 50, characters. */
const CUT_LENGTHS = [30, 50]
export const isCutSku = (ours: string, full: string) =>
  CUT_LENGTHS.includes(ours.length) && full.length > ours.length && full.startsWith(ours)

export function planStockUpdate(products: StockProduct[], rows: StockRow[]) {
  const bySku = new Map(rows.map((row) => [row.sku, row.qty]))
  const byCutSku = new Map<string, Set<string>>()
  for (const { sku } of rows) {
    for (const length of CUT_LENGTHS) {
      if (sku.length <= length) continue
      const cut = sku.slice(0, length)
      byCutSku.set(cut, (byCutSku.get(cut) ?? new Set()).add(sku))
    }
  }
  const changes: { id: string; qty: number }[] = []
  const missing: StockProduct[] = []
  let matched = 0
  for (const product of products) {
    const sku = product.seller_sku.trim().toUpperCase()
    const full = [...(byCutSku.get(sku) ?? [])]
    // Two different items that start the same: no guessing.
    const qty = bySku.get(sku) ?? (full.length === 1 ? bySku.get(full[0]) : undefined)
    if (qty === undefined) {
      missing.push(product)
      continue
    }
    matched += 1
    if (qty !== product.stock_qty || product.is_out_of_stock !== (qty === 0)) changes.push({ id: product.id, qty })
  }
  // The list has only what is in stock: a product counted before and gone now,
  // or whose partner number is nowhere in the list, is sold out. Our own codes
  // (D2H-...) and a known number under another name stay as they are.
  const numbers = new Set(rows.map((row) => row.sku.split("_")[0]))
  const gone = missing.filter(({ stock_qty, seller_sku }) => {
    const number = seller_sku.trim().toUpperCase().split("_")[0]
    return stock_qty > 0 || (/^\d/.test(number) && !numbers.has(number))
  })
  // More missing than found means a filtered or half-saved file, not empty shelves.
  const partial = gone.length > matched
  if (!partial) changes.push(...gone.map((product) => ({ id: product.id, qty: 0 })))
  return { changes, matched, soldOut: partial ? 0 : gone.length, partial, notInList: missing.length - gone.length }
}
