import { describe, expect, it } from "vitest";
import { buyerCanSeeInvoice } from "../lib/orders/buyer-invoice";

describe("buyerCanSeeInvoice", () => {
  it("shows the invoice only after payment is marked paid", () => {
    expect(buyerCanSeeInvoice({ status: "new", payment_status: "not_requested" })).toBe(false);
    expect(buyerCanSeeInvoice({ status: "confirmed", payment_status: "claimed" })).toBe(false);
    expect(buyerCanSeeInvoice({ status: "confirmed", payment_status: "paid" })).toBe(true);
    expect(buyerCanSeeInvoice({ status: "delivered", payment_status: "paid" })).toBe(true);
  });

  it("hides it again when the order is cancelled", () => {
    expect(buyerCanSeeInvoice({ status: "cancelled", payment_status: "paid" })).toBe(false);
  });
});
