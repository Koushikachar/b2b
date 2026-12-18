import { describe, expect, it } from "vitest";
import { amountLines } from "../lib/orders/amount-lines";

// Saved GST is displayed as recorded, including for historical orders.
describe("amountLines", () => {
  it("deducts the wallet last on a GST invoice", () => {
    const lines = amountLines({ products: 3168, wallet: 100, gst: 570.24 });
    expect(lines).toEqual([
      { label: "Subtotal", amount: 3168 },
      { label: "GST", amount: 570.24 },
      { label: "Direct2Hub wallet", amount: -100 },
    ]);
    expect(lines.reduce((sum, line) => sum + line.amount, 0)).toBeCloseTo(3638.24);
  });

  it("leaves out the wallet rows when none was used", () => {
    expect(amountLines({ products: 5000, wallet: 0, gst: 900 })).toEqual([
      { label: "Subtotal", amount: 5000 },
      { label: "GST", amount: 900 },
    ]);
  });

  it("applies coupon, delivery and GST before the wallet", () => {
    expect(amountLines({ products: 5000, coupon: 250, wallet: 100, delivery: 60, gst: 855 })).toEqual([
      { label: "Subtotal", amount: 5000 },
      { label: "Coupon discount", amount: -250 },
      { label: "Delivery", amount: 60 },
      { label: "GST", amount: 855 },
      { label: "Direct2Hub wallet", amount: -100 },
    ]);
  });

  it("shows one wallet payment even when it covers some GST", () => {
    expect(amountLines({ products: 1000, wallet: 1100, gst: 180 })).toEqual([
      { label: "Subtotal", amount: 1000 },
      { label: "GST", amount: 180 },
      { label: "Direct2Hub wallet", amount: -1100 },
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
      const sum = lines.reduce((s, l) => s + l.amount, 0);
      const before = c.products - (c.coupon ?? 0) + (c.delivery ?? 0) + c.gst - c.wallet;
      expect(Math.round(sum * 100) / 100).toBe(Math.round(before * 100) / 100);
    }
  });
});
