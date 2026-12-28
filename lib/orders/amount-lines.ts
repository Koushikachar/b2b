import { roundRupees } from "./quotation";

export type AmountLine = { label: string; amount: number };

/** Package: the products with GST in the price, so nothing is added below them. */
export function gstIncludedLines(input: { total: number; coupon?: number; wallet?: number }): AmountLine[] {
  const coupon = Number(input.coupon ?? 0);
  const wallet = Number(input.wallet ?? 0);
  return [
    { label: "Products, GST included", amount: roundRupees(input.total + coupon) },
    ...(coupon > 0 ? [{ label: "Coupon discount", amount: -coupon }] : []),
    ...(wallet > 0 ? [{ label: "Direct2Hub wallet", amount: -wallet }] : []),
  ];
}

/** Display rows include intermediate totals. Callers calculate the final balance separately. */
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
  const taxable = roundRupees(input.products - coupon);
  const lines: AmountLine[] = [];
  if (coupon > 0) {
    lines.push({ label: "Subtotal", amount: input.products });
    lines.push({ label: "Coupon discount", amount: -coupon });
  }
  lines.push({ label: "Taxable amount", amount: taxable });
  if (delivery > 0) lines.push({ label: "Delivery", amount: delivery });
  if (gst > 0) lines.push({ label: "GST", amount: gst });
  if (wallet > 0) {
    lines.push({ label: "Invoice total", amount: roundRupees(taxable + delivery + gst) });
    lines.push({ label: "Direct2Hub wallet", amount: -wallet });
  }
  return lines;
}
