import { beforeEach, describe, expect, it, vi } from "vitest"

type Row = Record<string, unknown> & { id: string; title: string; seller_sku: string }
let products: Row[] = []
let nextId = 1

/** A small products table: eq / in filters, insert and update. */
function from() {
  const filters: ((row: Row) => boolean)[] = []
  let change: Record<string, unknown> | null = null
  let added: Row | null = null
  const run = () => {
    if (added) return { data: added, error: null }
    const rows = products.filter((row) => filters.every((f) => f(row)))
    if (change) rows.forEach((row) => Object.assign(row, change))
    return { data: rows, error: null }
  }
  const q = {
    select: () => q,
    eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), q),
    is: (column: string, value: null) => (filters.push((row) => (row[column] ?? null) === value), q),
    in: (column: string, values: unknown[]) => (filters.push((row) => values.includes(row[column])), q),
    update: (values: Record<string, unknown>) => ((change = values), q),
    insert: (values: Record<string, unknown>) => ((added = { ...values, id: `p${nextId++}` } as Row), products.push(added), q),
    single: async () => run(),
    then: (done: (r: unknown) => void) => done(run()),
  }
  return q
}

vi.mock("next/server", () => ({ after: () => {} }))
vi.mock("@/lib/supplier/catalogue-cache", () => ({ refreshCatalogue: () => {} }))
vi.mock("@/lib/ai/index-product-image", () => ({ indexProductImages: async () => {} }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }))
vi.mock("@/lib/supplier/fetch-remote-image", () => ({ fetchRemoteImage: async () => new Uint8Array() }))
vi.mock("@/lib/image-optimize", () => ({ optimizeImageUpload: async () => ({}) }))
vi.mock("@/lib/auth/guard", () => ({ requireUser: async () => ({ supabase: { from }, user: { id: "u" } }), getVerifiedSupplierId: async () => "supplier" }))
vi.mock("@/lib/supplier/dashboard-store", () => ({ getDashboardStore: async () => ({ store: { id: "select" }, stores: [] }) }))
vi.mock("@/lib/storefront-cache", () => ({ getCachedActiveCategories: async () => [{ id: "11111111-1111-4111-8111-111111111111", name: "Kitchen" }] }))

const { importProductsChunk } = await import("@/lib/supplier/product-import-actions")

const TITLE = 'Steel Bottle 28" Large Size'
const row = (cells: Record<string, string> = {}) =>
  ({ title: TITLE, category: "Kitchen", description: "A strong steel bottle that keeps water cold for a full day of travel.", price: "100", ...cells }) as never
const send = (rows: never[], mode: "create" | "upsert" = "create") => importProductsChunk(rows.map((r, i) => ({ lines: [i + 2], rows: [r] })), mode)
const statuses = async (sent: ReturnType<typeof send>) => ((await sent) as { results: { status: string }[] }).results.map((r) => r.status)

describe("importing the same sheet again", () => {
  beforeEach(() => {
    products = []
    nextId = 1
  })

  it("adds the SKU and new details to the first import, without a copy", async () => {
    expect(await statuses(send([row({ hsn_code: "7323", stock: "40" })]))).toEqual(["created"])
    expect(products[0].seller_sku).toMatch(/^D2H-/)
    const sku = "17953_MULTI_HEART_KNOB_PULLS_STEEL_BOTTLE_1PC"
    expect(await statuses(send([row({ sku, gst_rate: "18" })]))).toEqual(["updated"])
    expect(products).toHaveLength(1)
    // The new SKU and GST are added; the empty HSN and stock cells deleted nothing.
    expect(products[0]).toMatchObject({ seller_sku: sku, gst_rate: 18, hsn_code: "7323", stock_qty: 40 })
  })

  it("changes the Select product, never its Dropship copy with the same SKU", async () => {
    const same = { title: TITLE, seller_sku: "BOTTLE-1", supplier_id: "supplier", status: "approved" }
    products = [
      { ...same, id: "copy", store_id: "dropship", source_product_id: "own" },
      { ...same, id: "own", store_id: "select" },
    ]
    expect(await statuses(send([row({ sku: "BOTTLE-1", price: "150" })], "upsert"))).toEqual(["updated"])
    expect(products.map((p) => p.price_per_unit)).toEqual([undefined, 150])
  })

  it("does not copy a product when the sheet still has no SKU", async () => {
    await send([row()])
    const sku = products[0].seller_sku
    expect(await statuses(send([row({ price: "120" })]))).toEqual(["updated"])
    expect(products).toHaveLength(1)
    expect(products[0]).toMatchObject({ seller_sku: sku, price_per_unit: 120 })
  })

  it("keeps products apart: another SKU, another shop, or two with the same title", async () => {
    await send([row({ sku: "OWN-SKU" })])
    expect(await statuses(send([row({ sku: "OTHER-SKU" })]))).toEqual(["created"])
    products = [{ id: "x", title: TITLE, seller_sku: "D2H-0123456789", status: "draft", supplier_id: "supplier", store_id: "core" }]
    expect(await statuses(send([row({ sku: "NEW-SKU" })]))).toEqual(["created"])
    products = ["D2H-0123456789", "D2H-ABCDEF0123"].map((seller_sku, i) => ({ id: `y${i}`, title: TITLE, seller_sku, status: "draft", supplier_id: "supplier", store_id: "select" }))
    expect(await statuses(send([row({ sku: "NEW-SKU" })]))).toEqual(["failed"])
    expect(products).toHaveLength(2)
  })
})
