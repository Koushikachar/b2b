"use server";

import { z } from "zod";
import { getAuthUser } from "@/lib/auth/session";
import { validAnswer } from "@/lib/buyer/questions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ question: z.string().max(40), answers: z.array(z.string().max(80)).min(1).max(20) });

/** Saves a customer's answer to one marketing question. */
export async function saveBuyerAnswer(input: z.input<typeof schema>): Promise<{ ok: boolean; message: string }> {
  const parsed = schema.safeParse(input);
  const answers = parsed.success ? validAnswer(parsed.data.question, parsed.data.answers) : null;
  if (!parsed.success || !answers) return { ok: false, message: "Choose an answer from the list." };
  const user = await getAuthUser(await createClient());
  if (!user) return { ok: false, message: "Log in to save your answer." };
  // Customers cannot write the table: the server saves the checked answer for this account only.
  const { error } = await createAdminClient()
    .from("buyer_answers")
    .upsert({ buyer_id: user.id, question: parsed.data.question, answers, created_at: new Date().toISOString() });
  if (error) {
    console.error("saveBuyerAnswer failed:", error.code);
    return { ok: false, message: "Could not save. Try again." };
  }
  return { ok: true, message: "" };
}
