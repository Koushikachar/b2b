import { canAccess, homeFor, isMemberRole, type DashboardArea, type MemberRole } from "@/lib/supplier/permissions";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { requireAdminMfa } from "@/lib/auth/admin-mfa";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { hasFullDashboard } from "@/lib/store-context-types";

export type AuthContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: { id: string };
};

export async function requireUser(): Promise<AuthContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(LOGIN_PATH);
  }

  return { supabase, user: { id: user.id } };
}

export async function requireAdmin(): Promise<AuthContext> {
  const ctx = await requireUser();
  const { data: profile } = await ctx.supabase
    .from("profiles")
    .select("user_type")
    .eq("id", ctx.user.id)
    .maybeSingle();

  if (profile?.user_type !== "admin") {
    redirect("/");
  }

  // Admin actions need an authenticator code from the last 12 hours. The
  // database enforces MFA too (internal.is_admin() requires aal2).
  await requireAdminMfa(ctx.supabase);

  return ctx;
}

/** "owner" owns the company; the rest are team roles (lib/supplier/permissions). */
export type SupplierRole = "owner" | MemberRole;

export type SupplierContext = {
  companyId: string;
  role: SupplierRole;
  verified: boolean;
};

/**
 * Single resolver for "my company": the owned company first, then a staffed
 * one. Every downstream query scopes by company id, so only this lookup
 * differs between owners and staff.
 *
 * Cached per request: dashboard layouts and their pages both resolve the
 * same company, and this avoids repeating the owner → membership chain.
 */
export const getSupplierContext = cache(async (
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<SupplierContext | null> => {
  const { data: owned } = await supabase
    .from("companies")
    .select("id, kyb_status")
    .eq("owner_id", userId)
    .maybeSingle();
  if (owned) {
    return {
      companyId: owned.id as string,
      role: "owner",
      verified: owned.kyb_status === "verified",
    };
  }
  const { data: membership } = await supabase
    .from("company_members")
    .select("company_id, role")
    .eq("user_id", userId)
    .maybeSingle();
  if (!membership) return null;
  const { data: company } = await supabase
    .from("companies")
    .select("id, kyb_status")
    .eq("id", membership.company_id as string)
    .maybeSingle();
  if (!company) return null;
  return {
    companyId: company.id as string,
    role: isMemberRole(membership.role) ? membership.role : "staff",
    verified: company.kyb_status === "verified",
  };
});

export async function getSupplierId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<string | null> {
  const ctx = await getSupplierContext(supabase, userId);
  if (!ctx) return null;
  return ctx.companyId;
}

// Backwards-compatible alias: all suppliers are internal and activated
// automatically, so verification no longer gates product management.
export const getVerifiedSupplierId = getSupplierId;

/**
 * Owner-only pages and actions (business profile, verification, margin,
 * team). Staff are sent back to the dashboard; strangers are not redirected
 * to onboarding anymore — the single onboarding page is reached explicitly.
 */
export async function requireOwnerCompany(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<string> {
  const ctx = await getSupplierContext(supabase, userId);
  if (!ctx) return "";
  if (ctx.role !== "owner") redirect("/supplier/dashboard");
  return ctx.companyId;
}
/**
 * Dashboard section guard: a team member outside this area (e.g. an order
 * manager opening Products) is sent to their own home section. The database
 * enforces the same rules, so this is about navigation, not the security
 * boundary.
 */
export async function requireDashboardArea(area: DashboardArea): Promise<void> {
  const { supabase, user } = await requireUser();
  const ctx = await getSupplierContext(supabase, user.id);
  if (ctx && !canAccess(ctx.role, area)) redirect(homeFor(ctx.role));
  // A products-only store (D2H Select for now) never shows Core's orders,
  // analytics or customers.
  if (area !== "products") {
    const { store } = await getDashboardStore();
    if (store && !hasFullDashboard(store.slug)) redirect("/supplier/dashboard/products");
  }
}
