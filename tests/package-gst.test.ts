import { describe, expect, it } from "vitest"
import { gstForLines, gstIncludedAmounts } from "@/lib/buyer/cart"
import { gstIncludedLines } from "@/lib/orders/amount-lines"

describe("Package amounts with GST in the price", () => {
  it("shows the first real order as one price, charging the same amount", () => {
    // DPACKAGE-100001: 975.12 + 48.76 GST.
    expect(gstIncludedAmounts([{ lineTotal: 975.12, gstRate: 5 }], 975.12)).toEqual({ products: 1023.88, discount: 0, gst: 48.76, total: 1023.88 })
  })

  it("adds up with mixed GST rates and a coupon", () => {
    const lines = [{ lineTotal: 1000, gstRate: 5 }, { lineTotal: 500, gstRate: 18 }]
    const shown = gstIncludedAmounts(lines, 1500, 150)
    expect(shown.total).toBeCloseTo(1350 + gstForLines(lines, 0.9), 2)
    expect(shown.products - shown.discount).toBeCloseTo(shown.total, 2)
    expect(shown.products).toBe(1640)
  })

  it("has no line that adds GST", () => {
    const rows = gstIncludedLines({ total: 1023.88, wallet: 100 })
    expect(rows).toEqual([{ label: "Products, GST included", amount: 1023.88 }, { label: "Direct2Hub wallet", amount: -100 }])
  })
})
