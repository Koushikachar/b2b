// Pure cart math: minimum value gate, slab pricing, summary totals.
// Kept dependency-free (no Supabase, no Next.js) so it unit-tests in isolation.
// Prices fed in here must already be customer prices resolved server-side from
// the storefront_prices view — never client-supplied numbers.

import type { CustomerPrices } from "@/lib/pricing";

// Re-exported from the shared formatter so existing imports keep working.
export { formatRupees } from "@/lib/format";

/** Shared cart-wide minimum subtotal (₹) required to check out. */
export const MIN_CART_VALUE = 3000;

export type CartLinePricing = {
  /** cart_items.id — carried opaquely so controls can update/remove the line. */
  cartItemId: string;
  productId: string;
  variantId: string | null;
  title: string;
  unit: string;
  /** Effective MOQ: variant moq, else base moq. Informational only. */
  moq: number;
  /** Effective stock: variant stock, else base stock. Informational only. */
  stockQty: number;
  quantity: number;
  imagePath: string | null;
  /** Owning supplier (filled by getCartSummary; absent in unit-test fixtures). */
  supplierId?: string;
  supplierName?: string;
  /** Product GST rate in percent (e.g. 5, 18); null/absent = no GST. */
  gstRate?: number | null;
  /** Customer prices of the product, so the cart page can price a new quantity itself. */
  pricing?: CustomerPrices;
};

export type PricedCartLine = CartLinePricing & {
  unitPrice: number;
  lineTotal: number;
};

export type CartSummary = {
  lines: PricedCartLine[];
  /** Total units across lines. */
  itemCount: number;
  subtotal: number;
  meetsMinimum: boolean;
  /** Rupees still needed to reach the minimum. 0 when met. */
  shortfall: number;
};

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Unit customer price for a line. Variant lines use their flat variant price
 * (slabs are product-level only); base lines use the best slab whose min_qty
 * the quantity reaches, else the base customer price. Null when unpriceable.
 */
export function priceForQuantity(
  pricing: CustomerPrices | null,
  variantId: string | null,
  quantity: number,
): number | null {
  if (!pricing || !Number.isFinite(quantity) || quantity < 1) return null;

  if (variantId) {
    const match = pricing.customer_variant_prices.find((v) => v.id === variantId);
    if (!match || !Number.isFinite(match.customer_price)) return null;
    return match.customer_price;
  }

  let best = pricing.customer_price;
  for (const slab of pricing.customer_price_slabs) {
    if (slab.min_qty <= quantity && slab.price < best) best = slab.price;
  }
  return Number.isFinite(best) ? best : null;
}

/**
 * GST in rupees for a set of lines, each at its product's own rate. Prices
 * are GST-exclusive, so GST is added on top. `taxableRatio` scales it when a
 * coupon lowers what is paid (GST is due on the discounted value), e.g.
 * group total / group subtotal. Rounded to the paisa.
 */
export function gstForLines(
  lines: { lineTotal: number; gstRate?: number | null }[],
  taxableRatio = 1,
): number {
  const gst = lines.reduce((sum, line) => sum + (line.lineTotal * (line.gstRate ?? 0)) / 100, 0);
  return roundCurrency(gst * taxableRatio);
}

/**
 * Package shows every amount with GST in it (owner, 2026-12-28): what the
 * products and the coupon come to that way. `total` is the amount charged, the
 * same as adding GST on top of the prices without it.
 */
export function gstIncludedAmounts(
  lines: { lineTotal: number; gstRate?: number | null }[],
  subtotal: number,
  discount = 0,
): { products: number; discount: number; gst: number; total: number } {
  const taxable = subtotal - discount;
  const gst = gstForLines(lines, subtotal > 0 ? taxable / subtotal : 0);
  const total = roundCurrency(taxable + gst);
  const products = roundCurrency(subtotal + gstForLines(lines));
  return { products, discount: roundCurrency(products - total), gst, total };
}

/** Price every line and roll up the shared-minimum gate. */
export function summarizeCart(
  lines: CartLinePricing[],
  resolvePrice: (line: CartLinePricing) => number | null,
  /** The shop's minimum (Core ₹3,000, Select ₹4,000: stores.min_order_value). */
  minimum: number = MIN_CART_VALUE,
): CartSummary {
  const priced: PricedCartLine[] = [];
  for (const line of lines) {
    const unitPrice = resolvePrice(line);
    if (unitPrice == null) continue; // unpriceable lines never count
    priced.push({ ...line, unitPrice, lineTotal: roundCurrency(unitPrice * line.quantity) });
  }

  const subtotal = roundCurrency(priced.reduce((sum, l) => sum + l.lineTotal, 0));
  const itemCount = priced.reduce((sum, l) => sum + l.quantity, 0);
  const meetsMinimum = subtotal >= minimum;

  return {
    lines: priced,
    itemCount,
    subtotal,
    meetsMinimum,
    shortfall: meetsMinimum ? 0 : roundCurrency(minimum - subtotal),
  };
}

/**
 * The cart as it will be once the customer's taps are saved: the same prices and rules as the
 * server, with the quantities changed on screen. 0 = removed.
 */
export function cartWithChanges(lines: CartLinePricing[], changed: Record<string, number>, minimum: number): CartSummary {
  const next = lines
    .map((line) => ({ ...line, quantity: changed[line.cartItemId] ?? line.quantity }))
    .filter((line) => line.quantity > 0);
  return summarizeCart(next, (line) => priceForQuantity(line.pricing ?? null, line.variantId, line.quantity), minimum);
}

/**
 * Parse a typed quantity: whole digits only, clamped up to the floor (the
 * line's MOQ). Returns null when the text is not a usable number, in which
 * case the caller reverts to the last good quantity.
 */
export function parseQuantityInput(raw: string, floor: number): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const value = Number.parseInt(raw.trim(), 10);
  if (!Number.isSafeInteger(value)) return null;
  return Math.max(1, floor, value);
}

/**
 * Per-line MOQ floor, independent of the cart-wide ₹2,500 gate: a quantity
 * below the line's effective MOQ (variant moq, else base moq) is rejected.
 * Returns the user-facing message, or null when the quantity is allowed.
 */
export function moqViolation(quantity: number, moq: number, unit: string): string | null {
  if (!Number.isInteger(quantity) || quantity < Math.max(1, moq)) {
    return `Minimum order is ${moq} ${unit}.`;
  }
  return null;
}

export type CartSupplierGroup = {
  supplierId: string;
  supplierName: string;
  lines: PricedCartLine[];
  subtotal: number;
};

/**
 * Group priced lines by owning supplier for per-store coupon boxes.
 * Lines without supplier info (legacy/test fixtures) fall into an
 * "unknown store" bucket so they are never dropped from the cart.
 */
export function groupCartLinesBySupplier(lines: PricedCartLine[]): CartSupplierGroup[] {
  const groups = new Map<string, CartSupplierGroup>();
  for (const line of lines) {
    const supplierId = line.supplierId ?? "unknown";
    let group = groups.get(supplierId);
    if (!group) {
      group = {
        supplierId,
        supplierName: line.supplierName ?? "Unknown store",
        lines: [],
        subtotal: 0,
      };
      groups.set(supplierId, group);
    }
    group.lines.push(line);
    group.subtotal += line.lineTotal;
  }
  return [...groups.values()];
}
