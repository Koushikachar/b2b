import { describe, expect, it, vi } from "vitest"
import { GET } from "../app/api/showcase/route"
import { SHOWCASE_BATCH } from "../lib/showcase"
import { getShopStoreBySlug, canSeeShop } from "@/shops/shared/current-shop"
import { getShowcasePage } from "@/lib/storefront-cache"

vi.mock("@/shops/shared/current-shop", () => ({
  canSeeShop: vi.fn(async () => true),
  getShopStoreBySlug: vi.fn(async (slug: string) => ({ slug, id: slug + "-id" })),
}))
vi.mock("@/lib/storefront-cache", () => ({
  getShowcasePage: vi.fn(async () => ({
    products: [{
      id: "p", supplier_id: "internal", pricing: { customer_price: 20, cost: 10 },
      images: [{ sort: 1, path: "second" }, { sort: 0, path: "cover" }],
    }],
    total: 2 * SHOWCASE_BATCH,
  })),
}))

const load = (query: string) => GET(new Request("http://localhost/api/showcase?" + query))

describe("homepage showcase continuation", () => {
  it.each([
    ["d2h-core", "winning", "is_winning"],
    ["d2h-select", "hot-selling", "is_hot_selling"],
  ])("uses the requested %s catalogue and %s flag", async (shop, kind, flag) => {
    const result = await load(`shop=${shop}&kind=${kind}&page=2`)
    expect(getShowcasePage).toHaveBeenCalledWith(flag, shop + "-id", SHOWCASE_BATCH, 2)
    const data = await result.json()
    expect(data.more).toBe(false)
    expect(data.cards[0].images).toEqual([{ sort: 0, path: "cover" }])
    expect(data.cards[0].pricing).toEqual({ customer_price: 20 })
    expect(data.cards[0]).not.toHaveProperty("supplier_id")
  })

  it("rejects malformed requests and never falls back to another store", async () => {
    expect((await load("shop=unknown&kind=winning&page=2")).status).toBe(400)
    expect((await load("shop=d2h-core&kind=winning&page=1.5")).status).toBe(400)
    vi.mocked(getShopStoreBySlug).mockResolvedValueOnce({ slug: "d2h-core" } as Awaited<ReturnType<typeof getShopStoreBySlug>>)
    expect((await load("shop=d2h-select&kind=winning&page=2")).status).toBe(404)
    vi.mocked(canSeeShop).mockResolvedValueOnce(false)
    expect((await load("shop=d2h-select&kind=winning&page=2")).status).toBe(404)
  })
})
