import { beforeEach, describe, expect, it, vi } from "vitest"

const PRODUCT = "11111111-1111-4111-8111-111111111111"
const jar = new Map<string, string>()

/** Chainable query: one Core product, an empty cart. */
function query(table: string) {
  const q = {
    select: () => q,
    eq: () => q,
    is: () => q,
    insert: () => q,
    single: async () => ({ data: { id: "line" }, error: null }),
    maybeSingle: async () => ({
      data: table === "products" ? { id: PRODUCT, moq: 1, unit: "pcs", supplier_id: "s", store_id: "core-id", is_out_of_stock: false } : null,
      error: null,
    }),
    then: (done: (r: unknown) => void) => done({ data: [], count: 1, error: null }),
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
vi.mock("@/lib/shop-store", () => ({
  getShopStore: async () => ({ id: "select-id", slug: "d2h-select" }),
  getShopStoreById: async (id: string) => (id === "core-id" ? { id, slug: "d2h-core" } : { id, slug: "d2h-select" }),
}))

const { addToCart } = await import("@/lib/buyer/cart-actions")

describe("adding a product from the other shop", () => {
  beforeEach(() => jar.clear())

  it("moves the visitor to the product's shop, so the cart page shows what was added", async () => {
    jar.set("d2b_store", "d2h-select")
    const form = new FormData()
    form.set("productId", PRODUCT)
    form.set("quantity", "1")
    expect((await addToCart({ ok: false, message: "" }, form)).ok).toBe(true)
    expect(jar.get("d2b_store")).toBe("d2h-core")
  })
})
