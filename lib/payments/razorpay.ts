import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

// Online payment for credit packs (Dropship) through Razorpay Standard Checkout.
// The keys live only in the server's .env: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and
// RAZORPAY_WEBHOOK_SECRET. Without them the "Buy credits" page says it is not open yet.
// Docs: razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps

const API = "https://api.razorpay.com/v1";

/** The public key id for the payment window, or null while online payment is not set up. */
export function razorpayKeyId(): string | null {
  return process.env.RAZORPAY_KEY_SECRET ? process.env.RAZORPAY_KEY_ID || null : null;
}

async function call<T>(path: string, body?: object): Promise<T> {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const response = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  // The answer may repeat account details, so only the status is logged.
  if (!response.ok) throw new Error(`Razorpay answered ${response.status}`);
  return (await response.json()) as T;
}

/** Razorpay counts in paise. */
export async function createGatewayOrder(rupees: number, receipt: string): Promise<string> {
  const order = await call<{ id: string }>("/orders", { amount: Math.round(rupees * 100), currency: "INR", receipt });
  return order.id;
}

export function signatureMatches(message: string, signature: string, secret: string | undefined): boolean {
  if (!secret) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(message).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

type Payment = { id: string; order_id: string | null; amount: number; currency: string; status: string };

/**
 * Adds the credits of a payment, once. Razorpay itself is asked what was paid, and the database
 * checks the amount, so nothing from the browser is trusted. False: not paid (yet).
 */
export async function settleCreditPayment(orderId: string, paymentId: string): Promise<boolean> {
  let payment = await call<Payment>(`/payments/${encodeURIComponent(paymentId)}`);
  if (payment.order_id !== orderId || payment.currency !== "INR") return false;
  // An uncaptured payment is given back to the customer by Razorpay after a few days.
  if (payment.status === "authorized") {
    payment = await call<Payment>(`/payments/${encodeURIComponent(paymentId)}/capture`, { amount: payment.amount, currency: "INR" });
  }
  if (payment.status !== "captured") return false;
  const { error } = await createAdminClient().rpc("complete_credit_purchase", {
    p_order: orderId,
    p_payment: payment.id,
    p_amount: payment.amount / 100,
  });
  if (error) throw new Error(`complete_credit_purchase failed: ${error.code} ${error.message}`);
  return true;
}
