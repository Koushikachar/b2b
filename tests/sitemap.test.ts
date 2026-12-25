import { beforeEach, describe, expect, it, vi } from "vitest"

let total = 0

/** Answers like the database API: never more than 1,000 rows, whatever range is asked for. */
function table(name: string) {
  let from = 0
  let to = 999
  const q = {
    select: () => q,
    eq: () => q,
    order: () => q,
    limit: () => q,
    range: (a: number, b: number) => ((from = a), (to = Math.min(b, a + 999)), q),
    then: (done: (r: unknown) => void) =>
      done({
        data: name === "products" ? Array.from({ length: Math.max(0, Math.min(to + 1, total) - from) }, (_, i) => ({ id: `p${from + i}`, updated_at: null })) : [],
        error: null,
      }),
  }
  return q
}

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: table }) }))

const { default: sitemap } = await import("@/app/sitemap")
const paths = async () => (await sitemap()).map((entry) => entry.url.replace(/^https?:\/\/[^/]+/, ""))

describe("sitemap", () => {
  beforeEach(() => {
    total = 5
  })

  it("lists every product, also past the 1,000 rows of one read", async () => {
    total = 2300
    const products = (await paths()).filter((path) => path.startsWith("/products/"))
    expect(new Set(products).size).toBe(2300)
  })

  it("lists Select's own pages", async () => {
    expect(await paths()).toEqual(expect.arrayContaining(["/select/winning", "/select/hot-selling", "/select/under/9", "/select/under/99"]))
  })

  it("has no redirecting address and no address twice", async () => {
    const all = await paths()
    expect(all).not.toContain("/")
    expect(new Set(all).size).toBe(all.length)
  })
})
