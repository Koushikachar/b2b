import { beforeEach, describe, expect, it, vi } from "vitest"

const PRODUCT = "11111111-1111-4111-8111-111111111111"
const VARIANT = "22222222-2222-4222-8222-222222222222"
let shop = "ecom-package"
let variantCount = 3
let stock = 100
let visible = true
const jar = new Map<string, string>()
const inserted: unknown[] = []

/** Chainable query: rows per table, enough for addToCart. */
function query(table: string) {
  const q = {
    select: () => q,
    eq: () => q,
    is: () => q,
    insert: (row: unknown) => (inserted.push(row), q),
    single: async () => ({ data: { id: "line" }, error: null }),
    maybeSingle: async () => ({
      data:
        table === "products"
          ? { id: PRODUCT, moq: 1, unit: "pcs", supplier_id: "s", store_id: "store", is_out_of_stock: false }
          : table === "product_variants"
            ? { id: VARIANT, moq: null, stock_qty: stock }
            : null,
      error: null,
    }),
    then: (done: (r: unknown) => void) => done({ data: [], count: table === "product_variants" ? variantCount : 1, error: null }),
  }
  return q
}

vi.mock("next/cache", () => ({ revalidatePath: () => {}, unstable_cache: (fn: unknown) => fn }))
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}))
vi.mock("next/server", () => ({ after: () => {} }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: query }) }))
vi.mock("@/lib/auth/session", () => ({ getSessionUser: async () => ({ id: "buyer" }) }))
vi.mock("@/lib/storefront/events", () => ({ logStorefrontEvent: () => {} }))
vi.mock("@/shops/shared/current-shop", () => ({
  canSeeShop: async () => visible,
  getShopStore: async () => ({ id: "store" }),
  getShopStoreById: async () => ({ id: "store", slug: shop }),
}))

const { addToCart } = await import("@/lib/buyer/cart-actions")

function add(variantId?: string) {
  const form = new FormData()
  form.set("productId", PRODUCT)
  form.set("quantity", "1")
  if (variantId) form.set("variantId", variantId)
  return addToCart({ ok: false, message: "" }, form)
}

describe("adding a Package product to the cart", () => {
  beforeEach(() => {
    shop = "ecom-package"
    variantCount = 3
    stock = 100
    visible = true
    jar.clear()
    inserted.length = 0
  })

  it("refuses a product with packs when no pack is chosen", async () => {
    expect(await add()).toMatchObject({ ok: false, message: expect.stringContaining("choose a size or pack") })
    expect(inserted).toEqual([])
  })

  it("saves nothing for someone the shop is still closed to", async () => {
    visible = false
    jar.set("d2b_store", "d2h-select")
    expect(await add(VARIANT)).toMatchObject({ ok: false, message: "This shop is not open yet." })
    expect(inserted).toEqual([])
    expect(jar.get("d2b_store")).toBe("d2h-select")
  })

  it("accepts the chosen pack", async () => {
    expect((await add(VARIANT)).ok).toBe(true)
    expect(inserted).toMatchObject([{ variant_id: VARIANT }])
  })

  it("moves the visitor to the product's shop, so the cart page shows what was added", async () => {
    jar.set("d2b_store", "d2h-select")
    await add(VARIANT)
    expect(jar.get("d2b_store")).toBe("ecom-package")
  })

  it("refuses a sold-out pack, but only in Package", async () => {
    stock = 0
    expect(await add(VARIANT)).toMatchObject({ ok: false, message: expect.stringContaining("sold out") })
    expect(inserted).toEqual([])
    shop = "d2h-core"
    expect((await add(VARIANT)).ok).toBe(true)
  })

  it("accepts a product that has no packs to choose", async () => {
    variantCount = 0
    expect((await add()).ok).toBe(true)
  })

  it("leaves Core and Select as they were", async () => {
    shop = "d2h-core"
    expect((await add()).ok).toBe(true)
  })
})
