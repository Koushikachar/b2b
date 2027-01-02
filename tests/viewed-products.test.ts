import { expect, it, vi } from "vitest"

vi.mock("@/lib/supplier/open-carts", () => ({ productFacts: vi.fn() }))

import { countInterest } from "@/lib/supplier/viewed-products"

const event = (product_id: string, session_id: string, kind: string, buyer_id: string | null = null) => ({ product_id, session_id, buyer_id, event: kind })

it("lists the most viewed product first and counts one person once", () => {
  const list = countInterest([
    event("mug", "phone", "view"),
    event("box", "phone", "view"),
    event("box", "phone", "view", "anu"),
    event("box", "laptop", "view", "anu"),
    event("box", "guest", "cart"),
    event("clip", "guest", "cart"),
    event("clip", "guest", "cart"),
  ])
  expect(list).toEqual([
    { productId: "box", views: 3, viewers: 1, adds: 1, adders: 1 },
    { productId: "mug", views: 1, viewers: 1, adds: 0, adders: 0 },
    { productId: "clip", views: 0, viewers: 0, adds: 2, adders: 1 },
  ])
})
