import { cache } from "react";
import { getAuthUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type AccountStore = {
  id: string;
  name: string;
  slug: string;
  status: string;
};

/**
 * Returns the stores the current account may access, resolved via the
 * account_stores membership table (one account → many stores). Returns an
 * empty array when the account has no linked stores.
 */
export const getAccountStores = cache(async (): Promise<AccountStore[]> => {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return [];

  const { data: stores } = await supabase
    .from("stores")
    .select("id, name, slug, status, account_stores!inner()")
    .eq("account_stores.profile_id", user.id)
    .eq("status", "active")
    .order("name");

  return (stores ?? []) as AccountStore[];
});

/** Returns the ids of the stores the current account may access. */
export async function getAccountStoreIds(): Promise<string[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data } = await supabase
    .from("account_stores")
    .select("store_id")
    .eq("profile_id", user.id);

  return (data ?? []).map((row) => row.store_id);
}
