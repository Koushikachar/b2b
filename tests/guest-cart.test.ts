import { beforeEach, describe, expect, it, vi } from "vitest"
import { GUEST_CART_COOKIE, GUEST_CART_MAX_LINES, decodeGuestCart, encodeGuestCart, withGuestLine, type GuestLine } from "@/lib/guest-cart"

const A = "11111111-1111-4111-8111-111111111111"
const B = "22222222-2222-4222-8222-222222222222"
const SIZE = "33333333-3333-4333-8333-333333333333"
const line = (productId: string, quantity = 1, variantId: string | null = null): GuestLine => ({ productId, variantId, quantity, shop: "d2h-select" })

const jar = new Map<string, string>()
const state = vi.hoisted(() => ({ user: null as { id: string } | null, added: [] as unknown[], gone: "" }))
vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ revalidatePath: () => {}, unstable_cache: (fn: unknown) => fn }))
vi.mock("next/server", () => ({ after: () => {} }))
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
}))
vi.mock("@/lib/auth/session", () => ({ getSessionUser: async () => state.user }))
vi.mock("@/lib/storefront/events", () => ({ logStorefrontEvent: () => {} }))
vi.mock("@/shops/shared/current-shop", () => ({
  canSeeShop: async () => true,
  getShopStore: async () => ({ id: "select", slug: "d2h-select" }),
  getShopStoreById: async () => ({ id: "select", slug: "d2h-select" }),
}))
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      let id = ""
      const q: Record<string, unknown> = {}
      for (const m of ["select", "is", "order", "update"]) q[m] = () => q
      q.eq = (column: string, value: string) => ((id = column === "id" ? value : id), q)
      q.insert = (row: unknown) => (state.added.push(row), q)
      q.single = async () => ({ data: { id: "row" }, error: null })
      q.maybeSingle = async () =>
        table === "products" && id !== state.gone ? { data: { id, moq: 2, unit: "pcs", supplier_id: "s", store_id: "select", is_out_of_stock: false }, error: null } : { data: null, error: null }
      q.then = (done: (value: unknown) => void) => done({ count: 1, data: [], error: null })
      return q
    },
  }),
}))

import { addToCart, getMyCartLines, mergeGuestCart, removeFromCart, updateCartQty } from "@/lib/buyer/cart-actions"

const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}
const none = { ok: false, message: "" }
const saved = () => decodeGuestCart(jar.get(GUEST_CART_COOKIE))

describe("the cart cookie", () => {
  it("keeps every line", () => {
    const lines = [line(A, 3), line(B, 12, SIZE)]
    expect(decodeGuestCart(encodeGuestCart(lines))).toEqual(lines)
  })
  it("fits in a browser cookie when full", () => {
    expect(encodeGuestCart(Array.from({ length: GUEST_CART_MAX_LINES }, () => ({ ...line(A, 99_999, SIZE), shop: "ecom-package" as const }))).length).toBeLessThan(3800)
  })
  it("drops what is not a real line", () => {
    const good = encodeGuestCart([line(A)])
    for (const bad of ["", "x", "~~", good.replace(".1.", ".-5."), good.replace(".1.", ".1e9."), good.replace("d2h-select", "nope"), "'; drop table.x.1.d2h-select"]) expect(decodeGuestCart(bad)).toEqual([])
  })
  it("adds, changes and removes a line", () => {
    expect(withGuestLine([line(A, 2)], line(A, 5))).toEqual([line(A, 5)])
    expect(withGuestLine([line(A), line(B)], line(A, 0))).toEqual([line(B)])
  })
})

describe("someone who is not logged in", () => {
  beforeEach(() => {
    jar.clear()
    state.user = null
    state.added = []
    state.gone = ""
  })

  it("adds, changes and removes products without an account", async () => {
    expect(await addToCart(none, form({ productId: A, quantity: "2" }))).toMatchObject({ ok: true, guest: true, cartCount: 1, line: { id: A, quantity: 2 } })
    expect(await addToCart(none, form({ productId: A, quantity: "2" }))).toMatchObject({ line: { quantity: 4 } })
    expect(await getMyCartLines()).toEqual({ [A]: { id: A, quantity: 4 } })
    expect((await updateCartQty(none, form({ cartItemId: A, quantity: "1" }))).ok).toBe(false)
    expect((await updateCartQty(none, form({ cartItemId: A, quantity: "6" }))).ok).toBe(true)
    expect(saved()).toEqual([line(A, 6)])
    expect(await removeFromCart(none, form({ cartItemId: A }))).toMatchObject({ ok: true, cartCount: 0 })
    expect(jar.has(GUEST_CART_COOKIE)).toBe(false)
    expect(state.added).toEqual([])
  })

  it("cannot add a product that is not for sale", async () => {
    state.gone = A
    expect((await addToCart(none, form({ productId: A, quantity: "2" }))).ok).toBe(false)
    expect(saved()).toEqual([])
  })

  it("keeps the cart when nobody has logged in yet", async () => {
    await addToCart(none, form({ productId: A, quantity: "2" }))
    expect(await mergeGuestCart()).toEqual({ added: 0, skipped: 0 })
    expect(saved()).toHaveLength(1)
  })

  it("moves the cart into the account once after logging in", async () => {
    await addToCart(none, form({ productId: A, quantity: "2" }))
    await addToCart(none, form({ productId: B, quantity: "3" }))
    state.user = { id: "buyer" }
    state.gone = B
    expect(await mergeGuestCart()).toEqual({ added: 1, skipped: 1 })
    expect(state.added).toEqual([{ buyer_id: "buyer", product_id: A, variant_id: null, quantity: 2 }])
    expect(await mergeGuestCart()).toEqual({ added: 0, skipped: 0 })
  })
})
