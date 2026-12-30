"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { getSupplierContext } from "@/lib/auth/guard";
import { formatRupees } from "@/lib/format";
import { WALLET_MAX_CHANGE } from "@/lib/supplier/platform";

export type WalletChangeState = { ok: boolean; message: string };

const schema = z.object({
  buyerId: z.uuid(),
  requestId: z.uuid(),
  direction: z.enum(["credit", "debit"]),
  amount: z.number().positive().max(WALLET_MAX_CHANGE).multipleOf(0.01),
  reason: z.string().trim().min(3).max(200),
  account: z.enum(["wallet", "credits"]),
});

/**
 * Add to or remove from a buyer's wallet. The database decides who may (only
 * the owner of Direct2Hub's own company) and never lets a wallet go below 0.
 */
export async function adjustBuyerWallet(input: z.infer<typeof schema>): Promise<WalletChangeState> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: `Enter an amount up to ${formatRupees(WALLET_MAX_CHANGE)} and a short reason.` };
  }
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  const ctx = user ? await getSupplierContext(supabase, user.id) : null;
  if (!ctx) return { ok: false, message: "Sign in again to continue." };

  const { buyerId, requestId, direction, amount, reason, account } = parsed.data;
  const { data, error } = await supabase.rpc("adjust_buyer_wallet", {
    p_company: ctx.companyId,
    p_buyer: buyerId,
    p_direction: direction,
    p_amount: amount,
    p_reason: reason,
    p_request: requestId,
    p_account: account,
  });
  if (error) {
    if (error.message.includes("wallet_too_low")) {
      return { ok: false, message: "The balance is less than this." };
    }
    if (error.message.includes("wallet_own")) {
      return { ok: false, message: "You can't change your own wallet." };
    }
    console.error("adjustBuyerWallet failed:", error.code, error.message);
    return {
      ok: false,
      message: error.message.includes("wallet_not_allowed")
        ? "This wallet can't be changed from here."
        : "Could not save. Please try again.",
    };
  }
  revalidatePath("/supplier/dashboard/audience", "layout");
  return {
    ok: true,
    message: `${formatRupees(amount)} ${direction === "credit" ? "added" : "removed"}. New balance ${formatRupees(Number(data))}.`,
  };
}
