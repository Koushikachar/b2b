import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { requireAdminMfa } from "@/lib/auth/admin-mfa";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Header } from "@/components/layout/header";
import { Main } from "@/components/layout/main";
import { TopBar } from "@/components/dashboard/top-bar";
import { AdminSidebar } from "./sidebar";

// Private workspace: never indexed.
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(LOGIN_PATH);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("user_type")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.user_type !== "admin") {
    redirect("/");
  }

  // Authenticator code required, re-checked every 12 hours (AUTH.md A-3/A-4).
  await requireAdminMfa(supabase);

  return (
    <SidebarProvider data-clarity-mask="true">
      <Suspense>
        <AdminSidebar
          pendingCount={0}
          user={{ name: "Admin", email: user.email ?? "" }}
        />
      </Suspense>
      <SidebarInset className="@container/content">
        <Header>
          <TopBar title="Admin dashboard" />
        </Header>
        <Main>{children}</Main>
      </SidebarInset>
    </SidebarProvider>
  );
}
