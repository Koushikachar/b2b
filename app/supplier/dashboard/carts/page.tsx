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
import { countGuestCarts, getOpenCarts, type OpenCart } from "@/lib/supplier/open-carts";
import { reachedMinimum } from "@/lib/supplier/cart-reminder";
import { CREDIT_SHOP, SHOPS, isShopSlug } from "@/shops/shared/slugs";

export const metadata: Metadata = { title: "Carts" };

const BASE = "/supplier/dashboard/carts";

/** What customers put in their cart and have not ordered yet, so the team can remind them. */
export default async function CartsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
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
  let guests = 0;
  let minimum = 0;
  try {
    const { from, to } = resolveRangeBounds(range, new Date());
    const [list, guestCount, { data: rules }] = await Promise.all([
      getOpenCarts(supabase, ctx.companyId, store.id, from, to),
      countGuestCarts(supabase, ctx.companyId, store.id, from, to),
      supabase.from("stores").select("min_order_value").eq("id", store.id).single(),
    ]);
    [carts, guests, minimum] = [list, guestCount, Number(rules?.min_order_value ?? 0)];
  } catch (error) {
    console.error("Open carts failed:", (error as Error).message);
  }
  const shop = SHOPS[store.slug].label;
  const credits = store.slug === CREDIT_SHOP;
  const ready = (carts ?? []).filter((cart) => reachedMinimum(cart, minimum));
  const worth = (list: OpenCart[]) => formatMoney(Math.round(list.reduce((sum, cart) => sum + cart.value, 0)), credits);

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Carts</h1>
          <p className="text-sm text-muted-foreground">
            {shop} · products customers added and have not ordered yet · last changed: {rangeLabel(range, true)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <DashboardRangeFilter range={range} base={BASE} />
          <ExcelButton report="carts" query={{ range }} />
        </div>
      </div>

      {!carts ? (
        <Alert variant="destructive">
          <AlertDescription>Could not load the carts. Refresh to try again.</AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiStat label="Customers with a cart" value={carts.length} caption={`${carts.filter((cart) => cart.phone).length} have a mobile number`} />
            <KpiStat label="Value of these carts" value={worth(carts)} caption="Today's prices, without GST" />
            {minimum > 0 ? <KpiStat label="Reached the minimum order" value={ready.length} caption={`${worth(ready)} · minimum ${formatMoney(minimum, credits)}`} /> : null}
            <KpiStat label="Guests who added to cart" value={guests} caption="Not logged in, so no name or number" />
          </div>
          {carts.length === 0 ? (
            <Empty>
              <EmptyTitle>No open carts in this period</EmptyTitle>
              <EmptyDescription>When a customer adds a product and does not order, it shows here.</EmptyDescription>
            </Empty>
          ) : (
            <section aria-labelledby="remind" className="flex flex-col gap-3">
              <div>
                <h2 id="remind" className="text-base font-semibold">Who to remind</h2>
                <p className="text-sm text-muted-foreground">WhatsApp opens with a message ready. You check it and send it yourself.</p>
              </div>
              <OpenCarts carts={carts} shop={shop} credits={credits} cartUrl={`${SITE_URL}/cart`} minimum={minimum} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
