import { escapeIlikePattern } from "@/lib/search-suggest"

export function productSearchFilter(term: string) {
  const pattern = JSON.stringify("%" + escapeIlikePattern(term).replaceAll("*", "_") + "%")
  return "title.ilike." + pattern + ",seller_sku.ilike." + pattern
}

export function productLabel(row: { title: string; seller_sku: string | null }) {
  return row.seller_sku ? row.seller_sku + " - " + row.title : row.title
}

export async function allRows<T>(load: (from: number, to: number) => PromiseLike<{
  data: T[] | null
  error: { code: string } | null
}>) {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await load(rows.length, rows.length + 499)
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < 500) return rows
  }
}
