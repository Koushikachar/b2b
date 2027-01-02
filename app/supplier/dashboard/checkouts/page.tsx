import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { DashboardRangeFilter } from "@/components/dashboard/dashboard-range-filter";
import { ExcelButton } from "@/components/dashboard/excel-button";
import { KpiStat } from "@/components/dashboard/kpi-stat";
import { OpenCarts } from "@/components/dashboard/open-carts";
import { getSupplierContext, requireDashboardArea } from "@/lib/auth/guard";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { getAuthUser } from "@/lib/auth/session";
import { formatMoney } from "@/lib/format";
import { SITE_URL } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { rangeLabel, parseDashboardRange, resolveRangeBounds } from "@/lib/supplier/analytics";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { countTeamCheckouts, getCheckouts, type OpenCart } from "@/lib/supplier/open-carts";
import { reachedMinimum } from "@/lib/supplier/cart-reminder";
import { CREDIT_SHOP, SHOPS, isShopSlug } from "@/shops/shared/slugs";

export const metadata: Metadata = { title: "Checkouts" };

const BASE = "/supplier/dashboard/checkouts";

/** Customers who opened the checkout, with the products and prices they saw, and whether an order came. */
export default async function CheckoutsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requireDashboardArea("all");
  const range = parseDashboardRange((await searchParams).range);
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect(LOGIN_PATH);
  const ctx = await getSupplierContext(supabase, user.id);
  if (!ctx) redirect("/supplier/onboarding");
  const { store } = await getDashboardStore();
  if (!store || !isShopSlug(store.slug)) redirect("/supplier/dashboard");

  let carts: OpenCart[] | null = null;
  let minimum = 0;
  let team = 0;
  try {
    const { from, to } = resolveRangeBounds(range, new Date());
    const [list, teamCount, { data: rules }] = await Promise.all([
      getCheckouts(supabase, ctx.companyId, store.id, from, to),
      countTeamCheckouts(supabase, ctx.companyId, store.id, from, to),
      supabase.from("stores").select("min_order_value").eq("id", store.id).single(),
    ]);
    [carts, team, minimum] = [list, teamCount, Number(rules?.min_order_value ?? 0)];
  } catch (error) {
    console.error("Checkouts failed:", (error as Error).message);
  }
  const shop = SHOPS[store.slug].label;
  const credits = store.slug === CREDIT_SHOP;
  const ready = (carts ?? []).filter((cart) => reachedMinimum(cart, minimum));
  const waiting = (carts ?? []).filter((cart) => !cart.orderReference);
  const worth = (list: OpenCart[]) => formatMoney(Math.round(list.reduce((sum, cart) => sum + cart.value, 0)), credits);

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Checkouts</h1>
          <p className="text-sm text-muted-foreground">
            {shop} · customers who opened the checkout · {rangeLabel(range, true)} · recorded from 2 Jan 2027
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <DashboardRangeFilter range={range} base={BASE} />
          <ExcelButton report="checkouts" query={{ range }} />
        </div>
      </div>

      {!carts ? (
        <Alert variant="destructive">
          <AlertDescription>Could not load the checkouts. Refresh to try again.</AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiStat label="Checkouts started" value={carts.length} caption={`${new Set(carts.map((cart) => cart.buyerId)).size} customers · ${worth(carts)}`} />
            <KpiStat label="Became an order" value={carts.length - waiting.length} caption="Ordered within a day of the checkout" />
            <KpiStat label="Did not order" value={waiting.length} caption={`${worth(waiting)}, without GST`} />
            {minimum > 0 ? <KpiStat label="Reached the minimum order" value={ready.length} caption={`${worth(ready)} · minimum ${formatMoney(minimum, credits)}`} /> : null}
          </div>
          {team > 0 ? (
            <p className="text-sm text-muted-foreground">
              {team === 1 ? "1 checkout" : `${team} checkouts`} by your own team in this period {team === 1 ? "is" : "are"} not shown or counted.
            </p>
          ) : null}
          {carts.length === 0 ? (
            <Empty>
              <EmptyTitle>No checkouts in this period</EmptyTitle>
              <EmptyDescription>When a customer opens the checkout, it shows here. Checkouts are recorded from 2 January 2027.</EmptyDescription>
            </Empty>
          ) : (
            <section aria-labelledby="remind" className="flex flex-col gap-3">
              <div>
                <h2 id="remind" className="text-base font-semibold">Who started a checkout</h2>
                <p className="text-sm text-muted-foreground">Products and prices are the ones the customer saw. WhatsApp opens with a message ready; you check it and send it yourself.</p>
              </div>
              <OpenCarts carts={carts} shop={shop} credits={credits} cartUrl={`${SITE_URL}/cart`} minimum={minimum} checkouts />
            </section>
          )}
        </>
      )}
    </div>
  );
}
