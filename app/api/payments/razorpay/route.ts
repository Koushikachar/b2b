import { createAdminClient } from "@/lib/supabase/admin";
import { settleCreditPayment, signatureMatches } from "@/lib/payments/razorpay";

/**
 * Razorpay tells the server about each payment (webhook events payment.authorized and
 * payment.captured), so credits arrive even when the buyer closes the page after paying.
 */
export async function POST(request: Request) {
  // The signature covers the exact bytes sent: check before parsing.
  const body = await request.text();
  if (!signatureMatches(body, request.headers.get("x-razorpay-signature") ?? "", process.env.RAZORPAY_WEBHOOK_SECRET)) {
    return new Response(null, { status: 401 });
  }

  let payment: { id?: string; order_id?: string | null } | undefined;
  try {
    payment = JSON.parse(body)?.payload?.payment?.entity;
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!payment?.id || !payment.order_id) return new Response(null, { status: 200 });

  try {
    // Payments taken with the same Razorpay account for something else are not ours.
    const { data, error } = await createAdminClient()
      .from("credit_purchases")
      .select("status")
      .eq("gateway_order_id", payment.order_id)
      .maybeSingle();
    if (error) throw new Error(error.code);
    if (data && data.status !== "paid") await settleCreditPayment(payment.order_id, payment.id);
  } catch (error) {
    // Razorpay sends the event again after an error.
    console.error("Razorpay webhook failed:", (error as Error).message);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 200 });
}
