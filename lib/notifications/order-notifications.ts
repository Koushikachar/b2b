// In-app order notifications. Each call records one row in
// notification_outbox; the buyer's Notifications page reads those rows.
// Payment confirmation also sends a separate WhatsApp message.
// Failure here never affects the order, which has already committed.

import { isValidUserPhone, normalizeUserPhone } from "@/lib/user-phone";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Buyer-facing order events shown on Account → Notifications. */
export type NotificationTemplate =
  | "order_confirmed_buyer"
  | "order_rejected_buyer"
  | "order_shipped_buyer"
  | "order_delivered_buyer"
  | "payment_confirmed_buyer"
  | "order_updated_buyer";

export async function recordOrderNotification(
  supabase: SupabaseClient,
  orderId: string,
  template: NotificationTemplate,
): Promise<void> {
  const { error } = await supabase.rpc("queue_order_notification", {
    p_order_id: orderId,
    p_template: template,
  });
  if (error) console.error("queue_order_notification failed:", error.code);
}

/** Best effort after the payment commits. Never log customer details or gateway credentials. */
export async function sendPaymentConfirmation(phone: unknown, reference: string) {
  const url = process.env.OPENWA_API_URL?.trim().replace(/\/+$/, "");
  const key = process.env.OPENWA_API_KEY?.trim();
  const session = process.env.OPENWA_SESSION_ID?.trim();
  if (!url || !key || !session) {
    console.error("Payment WhatsApp skipped: OpenWA is not configured.");
    return;
  }
  if (typeof phone !== "string" || !isValidUserPhone(phone)) {
    console.error("Payment WhatsApp skipped: invalid delivery phone.");
    return;
  }

  try {
    const response = await fetch(
      `${url}/sessions/${encodeURIComponent(session)}/messages/send-text`,
      {
        method: "POST",
        headers: { "X-API-Key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: `91${normalizeUserPhone(phone)}@c.us`,
          text: `Direct2Hub: Payment received for order ${reference}. Thank you!`,
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!response.ok || !(await response.json())?.messageId) {
      console.error("Payment WhatsApp unconfirmed:", response.status);
    }
  } catch {
    console.error("Payment WhatsApp request failed.");
  }
}
