export type AmountLine = { label: string; amount: number };

/** Apply wallet payments once, after delivery and GST. The caller adds the total. */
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
  const lines: AmountLine[] = [{ label: "Subtotal", amount: input.products }];
  if (coupon > 0) lines.push({ label: "Coupon discount", amount: -coupon });
  if (delivery > 0) lines.push({ label: "Delivery", amount: delivery });
  if (gst > 0) lines.push({ label: "GST", amount: gst });
  if (wallet > 0) lines.push({ label: "Direct2Hub wallet", amount: -wallet });
  return lines;
}
