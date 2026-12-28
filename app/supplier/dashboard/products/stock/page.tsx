import Link from "next/link";
import { redirect } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { getSupplierContext } from "@/lib/auth/guard";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { StockListForm } from "./stock-list-form";

/** Select only: stock counts from the partner's stock list. */
export default async function StockListPage() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect(LOGIN_PATH);
  const ctx = await getSupplierContext(supabase, user.id);
  if (!ctx) redirect("/supplier/onboarding");
  const { store } = await getDashboardStore();
  if (!ctx.verified || store?.slug !== "d2h-select") redirect("/supplier/dashboard/products");

  return (
    <div className="flex w-full flex-col gap-4">
      <div>
        <Link
          href="/supplier/dashboard/products"
          className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} className="size-4" />
          All products
        </Link>
        <h1 className="text-xl font-bold tracking-tight">Update Select stock</h1>
        <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-sm text-muted-foreground">
          <li>Sign in at diplbulk.in and open Stock list.</li>
          <li>Leave the search empty and press Export Excel.</li>
          <li>Upload that file here. Products are matched by SKU.</li>
        </ol>
      </div>
      <StockListForm />
    </div>
  );
}
