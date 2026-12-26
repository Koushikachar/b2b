import { describe, expect, it } from "vitest"
import { shopMargin } from "@/lib/pricing"

const [core, select, pack] = [{ id: "core", slug: "d2h-core" }, { id: "select", slug: "d2h-select" }, { id: "pack", slug: "ecom-package" }]

describe("margin", () => {
  it("is separate in every shop", () => {
    const company = { margin_pct: 20, margins: [{ store_id: "core", margin_pct: 35 }, { store_id: "select", margin_pct: 20 }, { store_id: "pack", margin_pct: 0 }] }
    expect([core, select, pack].map((store) => shopMargin(company, store))).toEqual([35, 20, 0])
  })

  it("falls back to the company's old margin, never for Package", () => {
    expect(shopMargin({ margin_pct: "20.00", margins: [] }, core)).toBe(20)
    expect(shopMargin({ margin_pct: 20 }, pack)).toBe(0)
    expect(shopMargin(null, core)).toBe(0)
  })
})
