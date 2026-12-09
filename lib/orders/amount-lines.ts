import { roundRupees } from "@/lib/orders/quotation";

export type AmountLine = { label: string; amount: number };

/**
 * The money rows shown on invoices, the order page and checkout, in the
 * owner's order (2026-12-09): Subtotal (products) → coupon → Direct2Hub wallet →
 * After wallet → Delivery → GST. The caller adds Total.
 *
 * GST is charged on the product price after any coupon, not on what is left
 * after the wallet (owner's choice), so these rows add up to the same total as
 * before. That is why the row after the wallet is "After wallet", not "Taxable
 * Value": the taxable value is the Subtotal less the coupon. It shows only when
 * wallet money was used. Wallet money beyond the products comes off after GST,
 * so "After wallet" never goes below zero.
 */
export function amountLines(input: {
  products: number;
  coupon?: number;
  wallet?: number;
  delivery?: number;
  gst: number;
}): AmountLine[] {
  const coupon = Number(input.coupon ?? 0);
  const wallet = Number(input.wallet ?? 0);
  const delivery = Number(input.delivery ?? 0);
  const gst = Number(input.gst);
  const afterCoupon = roundRupees(input.products - coupon);
  const walletOnProducts = Math.min(wallet, Math.max(afterCoupon, 0));
  const walletOnGst = roundRupees(wallet - walletOnProducts);

  const lines: AmountLine[] = [{ label: "Subtotal", amount: input.products }];
  if (coupon > 0) lines.push({ label: "Coupon discount", amount: -coupon });
  if (walletOnProducts > 0) {
    lines.push({ label: "Direct2Hub wallet", amount: -walletOnProducts });
    lines.push({ label: "After wallet", amount: roundRupees(afterCoupon - walletOnProducts) });
  }
  if (delivery > 0) lines.push({ label: "Delivery", amount: delivery });
  if (gst > 0) lines.push({ label: "GST", amount: gst });
  if (walletOnGst > 0) lines.push({ label: "Direct2Hub wallet (on GST)", amount: -walletOnGst });
  return lines;
}
