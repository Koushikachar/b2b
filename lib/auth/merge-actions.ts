"use server";

import { revalidatePath } from "next/cache";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthUser } from "@/lib/auth/session";
import { isSmsEnabled, toIndianE164 } from "@/lib/auth/sms";
import { clearOtpCount, countOtp, isOtpLimited } from "@/lib/auth/otp-limit";

/**
 * Join two accounts of one person. The caller is signed in to one and proves
 * the other with a login code sent to its email / number; only then does
 * merge_accounts (service role) move everything into the older account.
 */
export type MergeTarget = { kind: "email" | "phone"; value: string };
export type MergeState = { ok: boolean; message: string };

const tokenSchema = z.string().regex(/^\d{6}$/);
const emailSchema = z.email();

function parseTarget(target: MergeTarget): { email: string } | { phone: string } | null {
  const value = String(target?.value ?? "").trim();
  if (target?.kind === "phone") {
    const phone = isSmsEnabled() ? toIndianE164(value) : null;
    return phone ? { phone } : null;
  }
  const email = emailSchema.safeParse(value.toLowerCase());
  return target?.kind === "email" && email.success ? { email: email.data } : null;
}

/** Cookie-less: checking the other account must not touch this session. */
const otherAccountClient = () =>
  createAnonClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const SIGN_IN = { ok: false, message: "Sign in again to continue." };

export async function sendMergeCode(target: MergeTarget, captchaToken?: string): Promise<MergeState> {
  const id = parseTarget(target);
  if (!id) return { ok: false, message: "Check the email or mobile number." };
  if (!(await getAuthUser(await createClient()))) return SIGN_IN;

  const { error } = await otherAccountClient().auth.signInWithOtp({ ...id, options: { shouldCreateUser: false, captchaToken: captchaToken || undefined } });
  if (error) {
    console.error("sendMergeCode failed:", error.code, error.status);
    return {
      ok: false,
      message:
        error.status === 429
          ? "Too many codes requested. Please wait and try again."
          : "Could not send the code. Please try again.",
    };
  }
  return { ok: true, message: "Code sent." };
}

export async function confirmMerge(target: MergeTarget, rawToken: string): Promise<MergeState> {
  const id = parseTarget(target);
  const token = tokenSchema.safeParse(rawToken);
  if (!id || !token.success) return { ok: false, message: "Enter the 6-digit code." };
  const supabase = await createClient();
  const me = await getAuthUser(supabase);
  if (!me) return SIGN_IN;

  const key = "phone" in id ? id.phone : id.email;
  if (isOtpLimited("verify", key)) {
    return { ok: false, message: "Too many wrong codes. Ask for a new code and try again." };
  }
  const { data, error } =
    "phone" in id
      ? await otherAccountClient().auth.verifyOtp({ phone: id.phone, token: token.data, type: "sms" })
      : await otherAccountClient().auth.verifyOtp({ email: id.email, token: token.data, type: "email" });
  if (error || !data.user || !data.session) {
    countOtp("verify", key);
    return { ok: false, message: "That code did not work. Check it and try again." };
  }
  clearOtpCount("verify", key);

  let keptId: string | null = null;
  try {
    const merged = await createAdminClient().rpc("merge_accounts", { p_a: me.id, p_b: data.user.id });
    if (merged.error) console.error("merge_accounts failed:", merged.error.code, merged.error.message);
    else keptId = merged.data as string;
  } catch (err) {
    console.error("merge_accounts failed:", (err as Error).message);
  }
  if (!keptId) {
    return { ok: false, message: "These accounts can't be joined here. Please contact us for help." };
  }

  // This session belonged to the closed account: continue in the kept one.
  if (keptId !== me.id) {
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
    if (sessionError) console.error("merge session switch failed:", sessionError.code);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Your accounts are joined." };
}
