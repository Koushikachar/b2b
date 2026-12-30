import { DashboardShopInUrl } from "@/components/dashboard/dashboard-shop-in-url";
import { SHOPS, isShopSlug } from "@/shops/shared/slugs";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { getAuthUser } from "@/lib/auth/session";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Header } from "@/components/layout/header";
import { Main } from "@/components/layout/main";
import { TopBar } from "@/components/dashboard/top-bar";
import { SupplierSidebar } from "./sidebar";
import { DashboardStoreSelector } from "@/components/dashboard/dashboard-store-selector";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { hasFullDashboard } from "@/lib/store-context-types";
import { getSupplierContext } from "@/lib/auth/guard";
import { areaAccess } from "@/lib/supplier/permissions";

// Private workspace: never indexed.
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SupplierDashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);

  if (!user) {
    redirect(LOGIN_PATH);
  }

  const [{ data: profile }, { store: activeStore, stores: accountStores }, ctx] = await Promise.all([
    supabase.from("profiles").select("user_type").eq("id", user.id).maybeSingle(),
    getDashboardStore(),
    getSupplierContext(supabase, user.id),
  ]);
  // Owner: everything. Team members: their role's sections only. No company
  // context yet (e.g. a membership not visible yet): no sections at all.
  const roleAccess = ctx ? areaAccess(ctx.role) : { products: false, orders: false, all: false };
  // Products-only stores (D2H Select for now): the menu shows Products alone.
  const fullStore = !activeStore || hasFullDashboard(activeStore.slug);
  const access = fullStore ? roleAccess : { ...roleAccess, orders: false, all: false };

  let userType = profile?.user_type;

  // An account linked to stores is a supplier. Promote buyer->supplier on
  // first dashboard visit (an allowed self-transition per
  // internal.prevent_role_escalation).
  if (accountStores.length > 0 && userType === "buyer") {
    const { error: promoteError } = await supabase
      .from("profiles")
      .update({ user_type: "supplier" })
      .eq("id", user.id);
    if (!promoteError) userType = "supplier";
  }

  // Buyers without store access have no place in the supplier workspace.
  if (userType === "buyer") {
    redirect("/");
  }

  return (
    <SidebarProvider data-clarity-mask="true">
      <Suspense>
        <SupplierSidebar
          user={{
            name: profile?.user_type === "admin" ? "Admin" : "Supplier",
            email: user.email ?? "",
          }}
          kybStatus="verified"
          isStaff={ctx?.role !== "owner"}
          access={access}
          canArrange={fullStore && activeStore?.slug !== "ecom-package" && activeStore?.slug !== "dropshopping"}
          dropship={activeStore?.slug === "dropshopping"}
        />
      </Suspense>
      {activeStore && isShopSlug(activeStore.slug) ? (
        <Suspense>
          <DashboardShopInUrl shop={SHOPS[activeStore.slug].home.slice(1)} />
        </Suspense>
      ) : null}
      <SidebarInset className="@container/content">
        <Header>
          <TopBar
            title={activeStore ? `${activeStore.name} dashboard` : "Supplier dashboard"}
            actions={
              <DashboardStoreSelector
                stores={accountStores}
                selectedStoreId={activeStore?.id ?? null}
              />
            }
          />
        </Header>
        <Main>{children}</Main>
      </SidebarInset>
    </SidebarProvider>
  );
}
