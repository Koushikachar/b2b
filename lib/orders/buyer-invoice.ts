/**
 * The buyer's invoice exists once payment is marked paid, and goes away if
 * the order is cancelled. (The supplier's own copy is always available.)
 */
export function buyerCanSeeInvoice(order: { status: string; payment_status: string }): boolean {
  return order.payment_status === "paid" && order.status !== "cancelled";
}
