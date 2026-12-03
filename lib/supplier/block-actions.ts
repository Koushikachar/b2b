"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { getSupplierContext } from "@/lib/auth/guard";

export type BlockState = { ok: boolean; message: string };

const schema = z.object({
  buyerId: z.uuid(),
  days: z.union([z.literal(0), z.literal(7), z.literal(30), z.literal(-1)]),
  reason: z.string().trim().max(300),
});

/**
 * Suspend (7 / 30 days), ban (-1) or allow again (0) a buyer. The database
 * decides who may: only the owner of Direct2Hub's own company.
 */
export async function setBuyerBlock(input: z.infer<typeof schema>): Promise<BlockState> {
  const parsed = schema.safeParse(input);
  if (!parsed.success || (parsed.data.days !== 0 && parsed.data.reason.length < 3)) {
    return { ok: false, message: "Choose an option and write a short reason." };
  }
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  const ctx = user ? await getSupplierContext(supabase, user.id) : null;
  if (!ctx) return { ok: false, message: "Sign in again to continue." };

  const { error } = await supabase.rpc("set_buyer_block", {
    p_company: ctx.companyId,
    p_buyer: parsed.data.buyerId,
    p_days: parsed.data.days,
    p_reason: parsed.data.reason,
  });
  if (error) {
    console.error("setBuyerBlock failed:", error.code, error.message);
    return {
      ok: false,
      message: error.message.includes("block_not_allowed")
        ? "Only customers can be suspended, not team members, suppliers or admins. You can remove a team member in Settings."
        : "Could not save. Please try again.",
    };
  }
  revalidatePath("/supplier/dashboard/audience", "layout");
  return {
    ok: true,
    message: parsed.data.days === 0 ? "Account allowed again." : parsed.data.days === -1 ? "Account banned." : "Account suspended.",
  };
}
