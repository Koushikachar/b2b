import { expect, it, vi } from "vitest"

vi.mock("@/lib/storefront", () => ({ fetchCustomerPriceMap: vi.fn() }))
vi.mock("@/lib/supplier/interest-analytics", () => ({ allCustomers: vi.fn() }))

import { formatDateTime, istStamp } from "@/lib/format"
import type { CustomerPrices } from "@/lib/pricing"
import { cartReminder, reachedMinimum } from "@/lib/supplier/cart-reminder"
import { groupCarts, type CartRow } from "@/lib/supplier/open-carts"

const price = (customer_price: number): CustomerPrices => ({
  customer_price, customer_sample_price: null, customer_price_slabs: [{ min_qty: 10, price: customer_price - 1 }], customer_variant_prices: [{ id: "big", customer_price: 50 }],
})
const row = (buyer_id: string, product_id: string, quantity: number, added_at: string, extra: Partial<CartRow> = {}): CartRow => ({
  line_id: buyer_id + product_id, buyer_id, product_id, variant_id: null, title: product_id, variant_label: null, sku: null, quantity, added_at, marketing: true, in_stock: true, ...extra,
})
const anu = { id: "page-1", buyer_id: "anu", name: "Anu Rao", phone: "9876543210", city: "Surat" }
const carts = groupCarts(
  [row("anu", "Clip", 2, "2026-12-01"), row("anu", "Mug", 10, "2026-12-30"), row("bo", "Box", 1, "2026-12-31", { variant_id: "big", variant_label: "Large", marketing: false }), row("anu", "Lamp", 1, "2026-12-02", { in_stock: false })],
  new Map([["Clip", price(5)], ["Mug", price(20)], ["Box", price(9)], ["Lamp", price(100)]]),
  [anu],
  new Map([["Mug", "mug.webp"]]),
)

it("writes the time in India, also just after midnight and at noon", () => {
  expect(formatDateTime("2027-01-01T18:35:00Z")).toBe("2 Jan 2027, 12:05 am")
  expect(formatDateTime("2027-01-02T06:30:00Z")).toBe("2 Jan 2027, 12:00 pm")
  expect(istStamp("2027-01-02T10:10:00Z")).toBe("2027-01-02 15:40")
})

it("makes one cart per customer with today's prices, newest first", () => {
  expect(carts.map((cart) => cart.buyerId)).toEqual(["bo", "anu"])
  // 2 × 5, 10 × 19 (quantity price), 1 × 100
  expect(carts[1]).toMatchObject({ customerId: "page-1", name: "Anu Rao", phone: "9876543210", value: 300, updatedAt: "2026-12-30", marketing: true })
  expect(carts[0]).toMatchObject({ customerId: null, name: null, value: 50, marketing: false, items: [{ title: "Box — Large", image: null }] })
  expect(carts[1].items.map((item) => item.image)).toEqual([null, "mug.webp", null])
})

it("counts only products that can still be ordered towards the minimum order", () => {
  // Value 300, of which the sold out Lamp is 100.
  expect(carts[1].orderable).toBe(200)
  expect(reachedMinimum(carts[1], 200)).toBe(true)
  expect(reachedMinimum(carts[1], 201)).toBe(false)
})

it("tells only Core customers that the Surat warehouse is closing", () => {
  const text = (shop: string) => cartReminder(carts[1], shop, String, "x")
  expect(text("Core")).toContain("closing its Surat warehouse soon")
  expect(text("Select")).not.toContain("Surat")
})

it("reminds only about products that can still be ordered", () => {
  const text = cartReminder(carts[1], "Select", (value) => `₹${value}`, "https://direct2hub.in/cart")
  expect(text).toContain("Hi Anu, this is Direct2Hub.")
  expect(text).toContain("2 products in your Select cart (₹200)")
  expect(text).toContain("• Mug × 10")
  expect(text).not.toContain("Lamp")
  expect(cartReminder({ ...carts[0], name: "Name not added" }, "Select", String, "x")).toContain("Hi, this is Direct2Hub.")
})
