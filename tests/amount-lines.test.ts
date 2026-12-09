import { describe, expect, it } from "vitest";
import { amountLines } from "../lib/orders/amount-lines";

// Owner, 2026-12-09: invoices, the order page and checkout read
// Subtotal → Direct2Hub wallet → After wallet → GST → Total.
// GST stays on the product price (owner's choice), so totals do not change;
// the Subtotal (after any coupon) is the taxable value, so the row after the
// wallet is called "After wallet", not "Taxable Value".
describe("amountLines", () => {
  it("shows subtotal, wallet, after wallet, then GST", () => {
    expect(amountLines({ products: 5000, wallet: 100, gst: 900 })).toEqual([
      { label: "Subtotal", amount: 5000 },
      { label: "Direct2Hub wallet", amount: -100 },
      { label: "After wallet", amount: 4900 },
      { label: "GST", amount: 900 },
    ]);
  });

  it("leaves out the wallet rows when none was used", () => {
    expect(amountLines({ products: 5000, wallet: 0, gst: 900 })).toEqual([
      { label: "Subtotal", amount: 5000 },
      { label: "GST", amount: 900 },
    ]);
  });

  it("puts a coupon before the wallet, and delivery after it", () => {
    expect(amountLines({ products: 5000, coupon: 250, wallet: 100, delivery: 60, gst: 855 })).toEqual([
      { label: "Subtotal", amount: 5000 },
      { label: "Coupon discount", amount: -250 },
      { label: "Direct2Hub wallet", amount: -100 },
      { label: "After wallet", amount: 4650 },
      { label: "Delivery", amount: 60 },
      { label: "GST", amount: 855 },
    ]);
  });

  it("takes wallet beyond the products off after GST, so After wallet never goes below zero", () => {
    expect(amountLines({ products: 1000, wallet: 1100, gst: 180 })).toEqual([
      { label: "Subtotal", amount: 1000 },
      { label: "Direct2Hub wallet", amount: -1000 },
      { label: "After wallet", amount: 0 },
      { label: "GST", amount: 180 },
      { label: "Direct2Hub wallet (on GST)", amount: -100 },
    ]);
  });

  it("adds up to the same total as before", () => {
    const cases = [
      { products: 5000, wallet: 100, gst: 900 },
      { products: 5000, coupon: 250, wallet: 100, delivery: 60, gst: 855 },
      { products: 1000, wallet: 1100, gst: 180 },
      { products: 3333.33, wallet: 0.5, gst: 599.99 },
    ];
    for (const c of cases) {
      const lines = amountLines(c);
      const sum = lines.filter((l) => l.label !== "After wallet" && l.label !== "Subtotal")
        .reduce((s, l) => s + l.amount, lines.find((l) => l.label === "Subtotal")!.amount);
      const before = c.products - (c.coupon ?? 0) + (c.delivery ?? 0) + c.gst - c.wallet;
      expect(Math.round(sum * 100) / 100).toBe(Math.round(before * 100) / 100);
    }
  });
});
