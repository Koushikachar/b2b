import { expect, it } from "vitest";
import { applyCheckoutWallet } from "../lib/buyer/cart";

const group = {
  supplierId: "b", subtotal: 1000, total: 1000,
  lines: [{ lineTotal: 1000, gstRate: 18 }],
};

it("charges GST after wallet credit and keeps the original price when disabled", () => {
  expect(applyCheckoutWallet([group], 200)).toMatchObject({ wallet: 200, gst: 144, grandTotal: 944 });
  expect(applyCheckoutWallet([group], 0)).toMatchObject({ wallet: 0, gst: 180, grandTotal: 1180 });
  expect(applyCheckoutWallet([group], 1200)).toMatchObject({ wallet: 1000, gst: 0, grandTotal: 0 });
});

it("uses supplier ID order, then scales mixed rates after coupon and wallet", () => {
  const mixed = { ...group, total: 900, lines: [
    { lineTotal: 500, gstRate: 5 }, { lineTotal: 500, gstRate: 18 },
  ] };
  const result = applyCheckoutWallet([mixed, { ...group, supplierId: "a" }], 1100);
  expect(result.groups.map((g) => g.wallet)).toEqual([100, 1000]);
  expect(result).toMatchObject({ gst: 92, grandTotal: 892 });
});
