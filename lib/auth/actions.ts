"use server";

import { headers } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { buildAuthCallbackUrl } from "@/lib/auth/origin";
import { getPostLoginPath, LOGIN_PATH } from "@/lib/auth/paths";

export type AuthActionState = {
  ok: boolean;
  message: string;
};

export async function signInWithGoogle(formData: FormData): Promise<never> {
  const next = getPostLoginPath(formData.get("next")?.toString());
  const redirectTo = buildAuthCallbackUrl(await headers(), next);
  const supabase = await createClient();

  if (!redirectTo) {
    redirect("/auth/error?reason=redirect-unresolved");
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });

  if (error || !data.url) {
    redirect("/auth/error?reason=google-not-configured");
  }

  redirect(data.url);
}

export async function signOut(): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // Replace the signed-in page in history, so Back doesn't step into it.
  redirect(LOGIN_PATH, RedirectType.replace);
}
