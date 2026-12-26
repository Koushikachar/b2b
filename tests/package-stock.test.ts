import { describe, expect, it } from "vitest"
import { planStock } from "../scripts/lib/package-stock.mjs"

// Ten products: p0 has options a and b, the others are sold without options.
const links = [
  { product_id: "p0", variant_id: "a", source_id: 1, available: true },
  { product_id: "p0", variant_id: "b", source_id: 2, available: false },
  ...Array.from({ length: 9 }, (_, i) => ({ product_id: `p${i + 1}`, variant_id: null, source_id: i + 3, available: true })),
]
const feed = (changes: Record<number, boolean> = {}) => new Map(links.map((l) => [l.source_id, changes[l.source_id] ?? l.available]))

describe("planStock", () => {
  it("changes nothing when the partner's stock is the same", () => {
    expect(planStock(links, feed())).toMatchObject({ changed: 0, variantsIn: [], variantsOut: [], productsIn: [], productsOut: [] })
  })

  it("marks one option without closing the product", () => {
    expect(planStock(links, feed({ 2: true }))).toMatchObject({ variantsIn: ["b"], productsIn: [], productsOut: [] })
  })

  it("closes a product when its last option is gone, and opens it again", () => {
    const closed = planStock(links, feed({ 1: false }))
    expect(closed).toMatchObject({ variantsOut: ["a"], productsOut: ["p0"] })
    expect(planStock(closed.links!, feed())).toMatchObject({ variantsIn: ["a"], productsIn: ["p0"] })
  })

  it("treats an option missing from the feed as sold out", () => {
    const smaller = feed()
    smaller.delete(3)
    expect(planStock(links, smaller)).toMatchObject({ productsOut: ["p1"], variantsOut: [] })
  })

  it("does nothing when the feed is broken or almost everything changes", () => {
    expect(planStock(links, new Map()).skip).toBeTruthy()
    expect(planStock(links, feed({ 1: false, 3: false, 4: false, 5: false })).skip).toBeTruthy()
  })
})
