"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { createGatewayOrder, razorpayKeyId, settleCreditPayment, signatureMatches } from "@/lib/payments/razorpay";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CREDIT_PACKS } from "@/shops/dropship/packs";
import { canSeeShopSlug } from "@/shops/shared/current-shop";

export type StartedPurchase =
  | { ok: true; key: string; orderId: string; amount: number; name: string; email: string; phone: string }
  | { ok: false; message: string };

const MAX_STARTED_PER_HOUR = 20;

/** Opens one online payment for a credit pack. The price comes from the server's list. */
export async function startCreditPurchase(pack: number): Promise<StartedPurchase> {
  if (!CREDIT_PACKS.includes(pack)) return { ok: false, message: "Choose one of the credit packs." };
  const user = await getSessionUser(await createClient());
  if (!user) return { ok: false, message: "Sign in to buy credits." };
  if (!(await canSeeShopSlug("dropshopping"))) return { ok: false, message: "Dropship is not open yet." };
  const key = razorpayKeyId();
  if (!key) return { ok: false, message: "Online payment is not open yet. Message us on WhatsApp to add credits." };

  const admin = createAdminClient();
  const { count, error: countError } = await admin
    .from("credit_purchases")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if (countError || (count ?? 0) >= MAX_STARTED_PER_HOUR) {
    return { ok: false, message: "Too many tries. Please wait a while and try again." };
  }

  try {
    const orderId = await createGatewayOrder(pack, `credits-${crypto.randomUUID().slice(0, 30)}`);
    const { error } = await admin.from("credit_purchases").insert({ user_id: user.id, amount: pack, gateway_order_id: orderId });
    if (error) throw new Error(error.code);
    return { ok: true, key, orderId, amount: pack, name: user.fullName ?? "", email: user.email ?? "", phone: user.phone ?? "" };
  } catch (error) {
    console.error("startCreditPurchase failed:", (error as Error).message);
    return { ok: false, message: "Could not start the payment. Nothing was charged. Try again." };
  }
}

const paidSchema = z.object({
  orderId: z.string().regex(/^order_\w{1,40}$/),
  paymentId: z.string().regex(/^pay_\w{1,40}$/),
  signature: z.string().regex(/^[0-9a-f]{64}$/),
});

/** After the payment window closes: check the payment and add the credits now, without waiting for the webhook. */
export async function confirmCreditPurchase(input: z.input<typeof paidSchema>): Promise<{ ok: boolean; message: string }> {
  const waiting = { ok: false, message: "We are checking your payment. Your credits appear here in a few minutes." };
  const parsed = paidSchema.safeParse(input);
  const user = await getSessionUser(await createClient());
  if (!parsed.success || !user) return waiting;
  const { orderId, paymentId, signature } = parsed.data;
  if (!signatureMatches(`${orderId}|${paymentId}`, signature, process.env.RAZORPAY_KEY_SECRET)) return waiting;

  try {
    const { data } = await createAdminClient()
      .from("credit_purchases")
      .select("amount")
      .eq("gateway_order_id", orderId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!data || !(await settleCreditPayment(orderId, paymentId))) return waiting;
    revalidatePath("/dropship/credits");
    return { ok: true, message: `${Number(data.amount).toLocaleString("en-IN")} credits added.` };
  } catch (error) {
    // The webhook finishes it.
    console.error("confirmCreditPurchase failed:", (error as Error).message);
    return waiting;
  }
}
