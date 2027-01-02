import { describe, expect, it } from "vitest";
import {
  cartWithChanges,
  MIN_CART_VALUE,
  groupCartLinesBySupplier,
  moqViolation,
  parseQuantityInput,
  priceForQuantity,
  summarizeCart,
  type CartLinePricing,
  type PricedCartLine,
} from "../lib/buyer/cart";
import type { CustomerPrices } from "../lib/pricing";

const pricing: CustomerPrices = {
  customer_price: 100,
  customer_sample_price: null,
  customer_price_slabs: [
    { min_qty: 10, price: 95 },
    { min_qty: 50, price: 90 },
  ],
  customer_variant_prices: [{ id: "v1", customer_price: 120 }],
};

function line(overrides: Partial<CartLinePricing> = {}): CartLinePricing {
  return {
    cartItemId: "c1",
    productId: "p1",
    variantId: null,
    title: "Widget",
    unit: "pcs",
    moq: 5,
    stockQty: 100,
    quantity: 1,
    imagePath: null,
    ...overrides,
  };
}

describe("MIN_CART_VALUE", () => {
  it("is ₹3,000", () => {
    expect(MIN_CART_VALUE).toBe(3000);
  });
});

describe("moqViolation", () => {
  it("allows quantities at or above the MOQ", () => {
    expect(moqViolation(2, 2, "pcs")).toBeNull();
    expect(moqViolation(10, 2, "pcs")).toBeNull();
  });

  it("rejects quantities below the MOQ with a message", () => {
    expect(moqViolation(1, 2, "pcs")).toBe("Minimum order is 2 pcs.");
    expect(moqViolation(0, 2, "pcs")).toBe("Minimum order is 2 pcs.");
  });

  it("uses the singular unit for MOQ 1", () => {
    expect(moqViolation(0, 1, "box")).toBe("Minimum order is 1 box.");
  });

  it("rejects non-integers", () => {
    expect(moqViolation(2.5, 2, "pcs")).toBe("Minimum order is 2 pcs.");
  });
});

describe("parseQuantityInput", () => {
  it("parses plain digits", () => {
    expect(parseQuantityInput("12", 2)).toBe(12);
    expect(parseQuantityInput("007", 1)).toBe(7);
  });

  it("clamps up to the floor", () => {
    expect(parseQuantityInput("1", 2)).toBe(2);
  });

  it("returns null for empty, decimal, or non-numeric text", () => {
    expect(parseQuantityInput("", 1)).toBeNull();
    expect(parseQuantityInput("  ", 1)).toBeNull();
    expect(parseQuantityInput("2.5", 1)).toBeNull();
    expect(parseQuantityInput("-3", 1)).toBeNull();
    expect(parseQuantityInput("12a", 1)).toBeNull();
  });
});

describe("priceForQuantity", () => {
  it("returns the base price below the first slab", () => {
    expect(priceForQuantity(pricing, null, 9)).toBe(100);
  });

  it("picks the best slab the quantity reaches", () => {
    expect(priceForQuantity(pricing, null, 10)).toBe(95);
    expect(priceForQuantity(pricing, null, 49)).toBe(95);
    expect(priceForQuantity(pricing, null, 50)).toBe(90);
  });

  it("uses the flat variant price regardless of quantity", () => {
    expect(priceForQuantity(pricing, "v1", 1)).toBe(120);
    expect(priceForQuantity(pricing, "v1", 100)).toBe(120);
  });

  it("returns null for an unknown variant", () => {
    expect(priceForQuantity(pricing, "nope", 5)).toBeNull();
  });

  it("returns null without pricing or with bad quantity", () => {
    expect(priceForQuantity(null, null, 5)).toBeNull();
    expect(priceForQuantity(pricing, null, 0)).toBeNull();
  });
});

describe("summarizeCart", () => {
  const resolve = (l: CartLinePricing) =>
    priceForQuantity(pricing, l.variantId, l.quantity);

  it("totals lines and counts units", () => {
    const summary = summarizeCart(
      [line({ quantity: 2 }), line({ productId: "p2", quantity: 3 })],
      resolve,
    );

    expect(summary.subtotal).toBe(500);
    expect(summary.itemCount).toBe(5);
  });

  it("fails the gate below ₹3,000 with the shortfall", () => {
    const summary = summarizeCart([line({ quantity: 20 })], resolve);

    // 20 × 95 (slab) = 1900
    expect(summary.subtotal).toBe(1900);
    expect(summary.meetsMinimum).toBe(false);
    expect(summary.shortfall).toBe(1100);
  });

  it("passes the gate at exactly ₹3,000", () => {
    const summary = summarizeCart([line({ quantity: 30 })], () => 100);

    expect(summary.subtotal).toBe(3000);
    expect(summary.meetsMinimum).toBe(true);
    expect(summary.shortfall).toBe(0);
  });

  it("skips unpriceable lines", () => {
    const summary = summarizeCart([line({ quantity: 2 }), line({ productId: "p9", quantity: 5 })], (l) =>
      l.productId === "p9" ? null : resolve(l),
    );

    expect(summary.lines).toHaveLength(1);
    expect(summary.subtotal).toBe(200);
  });

  it("rounds paise without float drift", () => {
    const summary = summarizeCart([line({ quantity: 3 })], () => 33.333);

    expect(summary.subtotal).toBe(100);
  });

  it("is empty-cart safe", () => {
    const summary = summarizeCart([], () => 100);

    expect(summary).toEqual({
      lines: [],
      itemCount: 0,
      subtotal: 0,
      meetsMinimum: false,
      shortfall: MIN_CART_VALUE,
    });
  });
});

describe("groupCartLinesBySupplier", () => {
  function priced(overrides: Partial<PricedCartLine> = {}): PricedCartLine {
    return {
      cartItemId: "c1",
      productId: "p1",
      variantId: null,
      title: "Widget",
      unit: "pcs",
      moq: 5,
      stockQty: 100,
      quantity: 2,
      imagePath: null,
      unitPrice: 100,
      lineTotal: 200,
      ...overrides,
    };
  }

  it("groups lines by supplier with per-group subtotals", () => {
    const groups = groupCartLinesBySupplier([
      priced({ cartItemId: "c1", supplierId: "s1", supplierName: "Store One", lineTotal: 200 }),
      priced({ cartItemId: "c2", supplierId: "s2", supplierName: "Store Two", lineTotal: 500 }),
      priced({ cartItemId: "c3", supplierId: "s1", supplierName: "Store One", lineTotal: 300 }),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ supplierId: "s1", supplierName: "Store One", subtotal: 500 });
    expect(groups[0]?.lines).toHaveLength(2);
    expect(groups[1]).toMatchObject({ supplierId: "s2", subtotal: 500 });
  });

  it("buckets lines without supplier info instead of dropping them", () => {
    const groups = groupCartLinesBySupplier([priced({ lineTotal: 200 })]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.supplierId).toBe("unknown");
    expect(groups[0]?.subtotal).toBe(200);
  });
});

describe("cartWithChanges", () => {
  const pricing = { customer_price: 50, customer_sample_price: null, customer_price_slabs: [{ min_qty: 10, price: 40 }], customer_variant_prices: [] };
  const lines = [line({ cartItemId: "a", quantity: 2, pricing }), line({ cartItemId: "b", quantity: 1, pricing })];

  it("prices a new quantity like the server, with its quantity price", () => {
    expect(cartWithChanges(lines, {}, 300)).toMatchObject({ subtotal: 150, meetsMinimum: false, shortfall: 150 });
    expect(cartWithChanges(lines, { a: 10 }, 300)).toMatchObject({ subtotal: 450, meetsMinimum: true });
  });

  it("leaves out a removed product", () => {
    const cart = cartWithChanges(lines, { a: 0 }, 300);
    expect(cart.lines.map((l) => l.cartItemId)).toEqual(["b"]);
    expect(cart.subtotal).toBe(50);
  });
});
