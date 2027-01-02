import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { DashboardRangeFilter } from "@/components/dashboard/dashboard-range-filter";
import { ExcelButton } from "@/components/dashboard/excel-button";
import { KpiStat } from "@/components/dashboard/kpi-stat";
import { ViewedProducts } from "@/components/dashboard/viewed-products";
import { getSupplierContext } from "@/lib/auth/guard";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { getAuthUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseDashboardRange, rangeLabel } from "@/lib/supplier/analytics";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { getViewedProducts, type ViewedProduct } from "@/lib/supplier/viewed-products";

export const metadata: Metadata = { title: "Most viewed products" };

const BASE = "/supplier/dashboard/analytics/views";

/** Which products people look at and add to their cart, for the shop open in the dashboard. */
export default async function MostViewedPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = parseDashboardRange((await searchParams).range);
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect(LOGIN_PATH);
  const ctx = await getSupplierContext(supabase, user.id);
  if (!ctx) redirect("/supplier/onboarding");
  const { store } = await getDashboardStore();
  if (!store) redirect("/supplier/dashboard");

  let products: ViewedProduct[] | null = null;
  try {
    products = await getViewedProducts(supabase, ctx.companyId, range, store.id);
  } catch (error) {
    console.error("Viewed products failed:", (error as Error).message);
  }
  const sum = (key: "views" | "adds") => (products ?? []).reduce((total, p) => total + p[key], 0).toLocaleString("en-IN");
  const distinct = (key: "views" | "adds") => (products ?? []).filter((p) => p[key] > 0).length.toLocaleString("en-IN");

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Most viewed products</h1>
          <p className="text-sm text-muted-foreground">{store.name} · {rangeLabel(range)} · customers and guests; your team is not counted</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <DashboardRangeFilter range={range} base={BASE} />
          <ExcelButton report="most-viewed" query={{ range }} />
        </div>
      </div>

      {!products ? (
        <Alert variant="destructive">
          <AlertDescription>Could not load the products. Refresh to try again.</AlertDescription>
        </Alert>
      ) : products.length === 0 ? (
        <Empty>
          <EmptyTitle>No product views in this period</EmptyTitle>
          <EmptyDescription>Products appear here once customers open them or add them to their cart.</EmptyDescription>
        </Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <KpiStat label="Products viewed" value={distinct("views")} caption="Different products" />
            <KpiStat label="Product views" value={sum("views")} caption="Every time one was opened" />
            <KpiStat label="Products added to cart" value={distinct("adds")} caption="Different products" />
            <KpiStat label="Times added to cart" value={sum("adds")} caption="Also those removed or ordered later" />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>All products</CardTitle>
              <CardDescription>A product can be added to the cart from a list without being opened, so it can have more adds than views.</CardDescription>
            </CardHeader>
            <CardContent>
              <ViewedProducts products={products} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
