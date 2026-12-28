import { describe, expect, it } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"
import { attachListingExtras } from "@/lib/storefront"

/** Minimal products table: `.from().select().in()` resolves to these rows. */
function fakeClient(rows: Record<string, unknown>[], error: { code: string } | null = null) {
  return {
    from: () => ({ select: () => ({ in: async () => ({ data: error ? null : rows, error }) }) }),
  } as unknown as SupabaseClient
}

describe("attachListingExtras", () => {
  it("adds the Winning / Hot Selling flags from the products row", async () => {
    const out = await attachListingExtras(
      fakeClient([
        { id: "a", store: { slug: "d2h-select" }, stock_qty: 40, mrp: 199, is_out_of_stock: false, is_winning: true, is_hot_selling: false },
        { id: "b", mrp: null, is_out_of_stock: true, is_winning: true, is_hot_selling: true },
      ]),
      [{ id: "a" }, { id: "b" }],
    )
    expect(out).toEqual([
      { id: "a", store: { slug: "d2h-select" }, stock_qty: 40, mrp: 199, is_out_of_stock: false, is_winning: true, is_hot_selling: false, pack_price: null },
      { id: "b", store: null, stock_qty: null, mrp: null, is_out_of_stock: true, is_winning: true, is_hot_selling: true, pack_price: null },
    ])
  })

  it("shows no badges when the flags are null or the row is missing", async () => {
    const out = await attachListingExtras(
      fakeClient([{ id: "a", mrp: null, is_out_of_stock: null, is_winning: null, is_hot_selling: null }]),
      [{ id: "a" }, { id: "gone" }],
    )
    expect(out.map((p) => [p.id, p.is_winning, p.is_hot_selling])).toEqual([
      ["a", false, false],
      ["gone", false, false],
    ])
  })

  it("still returns the rows, without badges, when the read fails", async () => {
    const out = await attachListingExtras(fakeClient([], { code: "42501" }), [{ id: "a" }])
    expect(out).toEqual([{ id: "a", store: null, stock_qty: null, mrp: null, is_out_of_stock: false, is_winning: false, is_hot_selling: false, pack_price: null }])
  })
})
