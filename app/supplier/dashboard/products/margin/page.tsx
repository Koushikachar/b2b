import { redirect } from "next/navigation";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { requireOwnerCompany } from "@/lib/auth/guard";
import { COMPANY_MARGINS, shopMargin } from "@/lib/pricing";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { SHOPS, isShopSlug } from "@/shops/shared/slugs";
import { MarginForm } from "./margin-form";

export default async function SupplierMarginPage() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);

  if (!user) {
    redirect(LOGIN_PATH);
  }

  const companyId = await requireOwnerCompany(supabase, user.id);

  const [{ store }, { data: company, error: companyError }] = await Promise.all([
    getDashboardStore(),
    supabase.from("companies").select(`id, ${COMPANY_MARGINS}` as const).eq("id", companyId).maybeSingle(),
  ]);

  // Same distinction as app/supplier/dashboard/business/page.tsx: a failed read
  // must not be mistaken for a missing company.
  if (companyError) {
    console.error(
      "Supplier margin query failed:",
      companyError.code,
      companyError.message,
    );
    throw companyError;
  }

  if (!company) {
    redirect("/supplier/onboarding");
  }

  // Dropship sells at its base price.
  if (store?.slug === "dropshopping") redirect("/supplier/dashboard/products");

  const shopName = store ? (isShopSlug(store.slug) ? SHOPS[store.slug].label : store.name) : "your shop";

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="mb-1 grid min-w-0 gap-0.5">
        <h1 className="truncate text-xl font-bold tracking-tight">Margin · {shopName}</h1>
        <p className="text-sm text-muted-foreground">
          The markup added to your base price before buyers see it.
        </p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader className="border-b border-border px-5 py-4">
          <CardTitle>Margin on base price</CardTitle>
          <CardDescription>
            Only for {shopName}. Your other shops keep their own margin; choose
            another shop at the top to change it there.
          </CardDescription>
        </CardHeader>
        <div className="px-5 py-5">
          <MarginForm key={store?.id} marginPct={shopMargin(company, store)} storeId={store?.id ?? ""} shopName={shopName} />
        </div>
      </Card>
    </div>
  );
}
