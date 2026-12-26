import { describe, expect, it } from "vitest"
import { clampPlace } from "@/components/storefront/whatsapp-button"
import { d2hWhatsappLink } from "@/lib/orders/whatsapp-link"
import { shopMargin } from "@/lib/pricing"

const core = { id: "core", slug: "d2h-core" }
const select = { id: "select", slug: "d2h-select" }
const pack = { id: "pack", slug: "ecom-package" }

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

describe("WhatsApp help", () => {
  const message = (href: string) => new URL(href).searchParams.get("text")

  it("uses one number and talks about the shop the visitor is in", () => {
    const links = ["d2h-core", "d2h-select", "ecom-package"].map((storeSlug) => d2hWhatsappLink({ storeSlug }))
    expect(links.every((href) => href.startsWith("https://wa.me/919187166233?"))).toBe(true)
    expect(message(links[0])).toContain("Core")
    expect(message(links[1])).toContain("Select")
    expect(message(links[2])).toMatch(/Package.*boxes/)
  })

  it("never leaves the screen", () => {
    expect(clampPlace({ x: -50, y: 9999 }, 56, 390, 800)).toEqual({ x: 12, y: 732 })
    expect(clampPlace({ x: 9999, y: -5 }, 56, 390, 800)).toEqual({ x: 322, y: 12 })
    expect(clampPlace({ x: 100, y: 200 }, 56, 390, 800)).toEqual({ x: 100, y: 200 })
  })
})
