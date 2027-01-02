import { Suspense } from "react"
import { ShopInterestsCard } from "@/components/dashboard/shop-interests-card"
import { isShopSlug } from "@/shops/shared/slugs"
import { COMPANY_MARGINS, shopMargin } from "@/lib/pricing"
import { requireDashboardArea } from "@/lib/auth/guard";
import { getDashboardStore } from "@/lib/supplier/dashboard-store"
import Link from "next/link"
import Image from "next/image"
import { redirect } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Add01Icon,
  ArrowRight01Icon,
  Building02Icon,
  ChartAverageIcon,
  DeliveryTruck01Icon,
  Package01Icon,
  ShieldCheckIcon,
  ShoppingCart01Icon,
  Wallet01Icon,
  Invoice01Icon,
} from "@hugeicons/core-free-icons"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { createClient } from "@/lib/supabase/server"
import { getAuthUser } from "@/lib/auth/session"
import { LOGIN_PATH } from "@/lib/auth/paths"
import { fetchCustomerPricing } from "@/lib/pricing-data"
import { getAccountStores } from "@/lib/supplier/account-stores"
import { formatRupees, stockLabel } from "@/lib/format"
import { orderAmount } from "@/lib/orders/quotation"
import {
  rangeLabel,
  getDashboardMetrics,
  parseDashboardRange,
} from "@/lib/supplier/analytics"
import { InterestNumbers } from "@/components/dashboard/interest-numbers"
import { KpiStat } from "@/components/dashboard/kpi-stat"
import { KpiRowSkeleton } from "@/components/dashboard/skeletons"
import {
  AttentionPanel,
  type AttentionItem,
} from "@/components/dashboard/attention-panel"
import {
  ProfileCompletionCard,
  profileChecklist,
} from "@/components/dashboard/profile-completion"
import { StatusBadge } from "@/components/dashboard/status-badge"
import { DashboardRangeFilter } from "@/components/dashboard/dashboard-range-filter"
import { SalesChart } from "@/components/dashboard/lazy-charts"
import { ConversionChart } from "@/components/dashboard/lazy-charts"
import { StoreLinkCard } from "@/components/dashboard/store-link-card"

function logoUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/company_logos/${path}`
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—"
  return new Date(value).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

const CARD_LINK_CLASS =
  "press block min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&>div]:h-full [&>div]:transition-shadow [&>div]:hover:shadow-md"

export default async function SupplierOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>
}) {
  // The overview (sales, analytics) is for full-access roles only.
  await requireDashboardArea("all");

  const { range: rawRange } = await searchParams
  const range = parseDashboardRange(rawRange)

  const supabase = await createClient()
  const user = await getAuthUser(supabase)

  if (!user) {
    redirect(LOGIN_PATH)
  }

  const [accountStores, { store: activeStore }] = await Promise.all([getAccountStores(), getDashboardStore()])
  // Products, orders and totals below are this store's (Core and Select apart).
  const storeId = activeStore?.id ?? null
  const inStore = storeId ? { store_id: storeId } : {}

  // An account that has not been linked to any store yet sees an empty state
  // with a setup button instead of being forced through onboarding.
  if (accountStores.length === 0) {
    return (
      <div className="mx-auto w-full max-w-2xl p-6">
        <div className="text-center">
          <h1 className="text-xl font-bold tracking-tight">Set up your stores</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Link your account to the stores you want to manage before opening
            the dashboard.
          </p>
        </div>
        <div className="mt-8 flex justify-center">
          <Button
            render={<Link href="/supplier/onboarding" />}
            nativeButton={false}
          >
            Set up stores
          </Button>
        </div>
      </div>
    )
  }

  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select(
      `id, business_name, contact_person, phone, address, city, state, pincode, gstin, pan, bank_account, bank_ifsc, gst_certificate_path, pan_card_path, license_path, kyb_status, rejection_note, logo_path, submitted_at, ${COMPANY_MARGINS}` as const
    )
    .eq("owner_id", user.id)
    .maybeSingle()

  // See app/supplier/dashboard/business/page.tsx: a failed read must not be
  // mistaken for a missing company.
  if (companyError) {
    console.error(
      "Supplier overview company query failed:",
      companyError.code,
      companyError.message
    )
    throw companyError
  }

  // Linked to stores but no company profile yet: show the setup state.
  if (!company) {
    return (
      <div className="mx-auto w-full max-w-2xl p-6">
        <div className="text-center">
          <h1 className="text-xl font-bold tracking-tight">Set up your business</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Create your business profile to start selling on your stores.
          </p>
        </div>
        <div className="mt-8 flex justify-center">
          <Button
            render={<Link href="/supplier/onboarding" />}
            nativeButton={false}
          >
            Set up business
          </Button>
        </div>
      </div>
    )
  }

  const verified = true

  // Analytics resolve alongside the product stats so the range filter costs
  // no extra latency. A failure here degrades to an inline error — the
  // product sections below still render.
  const metricsSettled = getDashboardMetrics(
    supabase,
    company.id as string,
    range,
    undefined,
    storeId
  ).then(
    (metrics) => ({ metrics, error: null as string | null }),
    (error: unknown) => ({
      metrics: null,
      error:
        error instanceof Error ? error.message : "Could not load analytics.",
    })
  )

  const thirtyDaysAgo = new Date(
    // eslint-disable-next-line react-hooks/purity -- server component: per-request timestamp
    Date.now() - 30 * 24 * 60 * 60 * 1000
  ).toISOString()

  // Counts, recent orders and recent products are independent reads; start
  // them all together while analytics resolves in the background.
  const [
    [
      { count: totalCount },
      { count: liveCount },
      { count: pendingCount },
      { count: rejectedCount },
      { count: monthCount },
      { count: paymentClaimCount },
    ],
    { data: recentOrders },
    { data: recent },
  ] = await Promise.all([
    Promise.all([
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", company.id)
        .match(inStore),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", company.id)
        .match(inStore)
        .eq("status", "approved"),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", company.id)
        .match(inStore)
        .eq("status", "pending"),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", company.id)
        .match(inStore)
        .eq("status", "rejected"),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", company.id)
        .match(inStore)
        .gte("created_at", thirtyDaysAgo),
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", company.id)
        .match(inStore)
        .eq("payment_status", "claimed"),
    ]),
    supabase
      .from("orders")
      .select(
        "id, reference, status, payment_status, subtotal, gst_amount, wallet_amount, created_at, delivery, quotations(status, version, total)"
      )
      .eq("supplier_id", company.id)
        .match(inStore)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("products")
      .select("id, title, unit, moq, stock_qty, status, created_at")
      .eq("supplier_id", company.id)
        .match(inStore)
      .order("created_at", { ascending: false })
      .limit(6),
  ])

  // Analytics and pricing are independent; pricing only needs the recently
  // loaded product ids, so it should not queue behind the analytics read.
  const [{ metrics, error: metricsError }, recentPricing] = await Promise.all([
    metricsSettled,
    fetchCustomerPricing(
      supabase,
      (recent ?? []).map((p) => ({
        id: p.id as string,
        margin_pct: shopMargin(company, activeStore),
      }))
    ),
  ])

  const checklist = profileChecklist(company)
  const missingCount = checklist.items.filter((i) => !i.done).length

  const attention: AttentionItem[] = []

  if ((paymentClaimCount ?? 0) > 0) {
    attention.push({
      id: "payment-claims",
      title: `${paymentClaimCount} payment claim${paymentClaimCount === 1 ? "" : "s"} to verify`,
      description:
        "Buyers say they have paid. Check the reference in your bank/UPI, then confirm or mark it not received.",
      severity: "warning",
      href: "/supplier/dashboard/orders?payment=claimed",
      actionLabel: "Verify",
    })
  }

  if ((metrics?.quoteQueue.count ?? 0) > 0) {
    attention.push({
      id: "quotes-waiting",
      title: `${metrics?.quoteQueue.count} quotation${metrics?.quoteQueue.count === 1 ? "" : "s"} awaiting a buyer response`,
      description: "Review the quote or contact the buyer if it is urgent.",
      severity: "info",
      href: "/supplier/dashboard/orders?status=quoted",
      actionLabel: "Review",
    })
  }

  if (missingCount > 0) {
    attention.push({
      id: "profile",
      title: "Complete your business profile",
      description: `${missingCount} detail${missingCount === 1 ? "" : "s"} missing — buyers see this on your storefront.`,
      severity: "info",
      href: "/supplier/dashboard/business",
      actionLabel: "Complete",
    })
  }

  const kybTitle: Record<string, string> = {
    draft: "Start your application",
    pending: "Under review",
    verified: "You are verified",
    rejected: "Needs changes",
  }

  const hasSales = (metrics?.salesSeries ?? []).some((p) => p.sales > 0)
  const hasSessions = (metrics?.sessions ?? 0) > 0

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {company.logo_path ? (
            <div className="relative size-11 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
              <Image
                src={logoUrl(company.logo_path)}
                alt=""
                fill
                sizes="44px"
                className="object-cover"
              />
            </div>
          ) : (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted [&_svg]:size-5">
              <HugeiconsIcon icon={Building02Icon} strokeWidth={2} />
            </span>
          )}
          <div className="grid min-w-0 flex-col gap-0.5">
            <h1 className="truncate text-xl font-bold tracking-tight">
              {company.business_name}
            </h1>
            <p className="flex items-center gap-2 truncate text-sm text-muted-foreground">
              <span className="truncate">
                {kybTitle[company.kyb_status] ?? company.kyb_status}
              </span>
              <StatusBadge status="kyb" value={company.kyb_status} />
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            render={<Link href="/products" />}
            nativeButton={false}
            variant="outline"
          >
            View marketplace
          </Button>
          {verified ? (
            <Button
              render={<Link href="/supplier/dashboard/products/new" />}
              nativeButton={false}
            >
              <HugeiconsIcon icon={Add01Icon} strokeWidth={2} />
              Add product
            </Button>
          ) : null}
        </div>
      </div>

      {company.kyb_status === "rejected" && company.rejection_note ? (
        <Alert variant="destructive">
          <AlertDescription>{company.rejection_note}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold tracking-tight">
            Sales analytics
          </h2>
          <p className="text-sm text-muted-foreground">
            {rangeLabel(range)} · live from your orders and store
            visits
          </p>
        </div>
        <DashboardRangeFilter range={range} />
      </div>

      {activeStore && isShopSlug(activeStore.slug) && activeStore.slug !== "dropshopping" ? (
        <Suspense fallback={null}>
          <ShopInterestsCard storeId={activeStore.id} shop={activeStore.slug} />
        </Suspense>
      ) : null}

      {activeStore ? (
        <Suspense fallback={<KpiRowSkeleton count={3} />}>
          <InterestNumbers supplierId={company.id} storeId={activeStore.id} range={range} />
        </Suspense>
      ) : null}

      {metricsError || !metrics ? (
        <Alert variant="destructive">
          <AlertDescription>
            Couldn&apos;t load sales analytics
            {metricsError ? `: ${metricsError}` : "."} Product stats below are
            unaffected.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link href="/supplier/dashboard/orders" className={CARD_LINK_CLASS}>
              <KpiStat
                label="Total sales"
                value={formatRupees(metrics.salesTotal)}
                caption={`${metrics.orderCount} paid order${metrics.orderCount === 1 ? "" : "s"} · products price · ${rangeLabel(range, true)}`}
                icon={Wallet01Icon}
              />
            </Link>
            <Link href="#analytics-charts" className={CARD_LINK_CLASS}>
              <KpiStat
                label="Store conversion"
                value={`${metrics.conversionPct}%`}
                caption={`${metrics.sessions} visitor${metrics.sessions === 1 ? "" : "s"} · who ordered ÷ all`}
                icon={ChartAverageIcon}
              />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Link
              href="/supplier/dashboard/orders?status=new"
              className={CARD_LINK_CLASS}
            >
              <KpiStat
                label="New orders"
                value={metrics.newOrders.count}
                caption={`${formatRupees(metrics.newOrders.value)} to review`}
                icon={ShoppingCart01Icon}
                accent="info"
              />
            </Link>
            <Link
              href="/supplier/dashboard/orders?status=quoted"
              className={CARD_LINK_CLASS}
            >
              <KpiStat
                label="Quotes awaiting buyer"
                value={metrics.quoteQueue.count}
                caption={formatRupees(metrics.quoteQueue.value)}
                icon={Invoice01Icon}
                accent="warning"
              />
            </Link>
            <Link
              href="/supplier/dashboard/orders?status=confirmed"
              className={CARD_LINK_CLASS}
            >
              <KpiStat
                label="Ready to ship"
                value={metrics.shipQueue.count}
                caption={formatRupees(metrics.shipQueue.value)}
                icon={DeliveryTruck01Icon}
                accent="violet"
              />
            </Link>
          </div>

          <div
            id="analytics-charts"
            className="grid scroll-mt-4 grid-cols-1 gap-4 lg:grid-cols-2"
          >
            <Card>
              <CardHeader>
                <CardTitle>Sales</CardTitle>
                <CardDescription>
                  Revenue per {metrics.seriesGranularity} ·{" "}
                  {rangeLabel(range, true)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {hasSales ? (
                  <SalesChart data={metrics.salesSeries} />
                ) : (
                  <Empty>
                    <EmptyTitle>No sales in this range</EmptyTitle>
                    <EmptyDescription>
                      Orders placed in this period will appear here.
                    </EmptyDescription>
                  </Empty>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Conversion</CardTitle>
                <CardDescription>
                  Visitors who ordered ÷ all visitors ·{" "}
                  {rangeLabel(range, true)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {hasSessions ? (
                  <ConversionChart data={metrics.conversionSeries} />
                ) : (
                  <Empty>
                    <EmptyTitle>No store visits yet</EmptyTitle>
                    <EmptyDescription>
                      Share your store link to start tracking conversion.
                    </EmptyDescription>
                  </Empty>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <KpiStat
              label="Abandoned checkouts"
              value={metrics.abandonedCount}
              caption="Carts with no order in this period"
              icon={ShoppingCart01Icon}
            />
            <StoreLinkCard storePath={`/store/${company.id}`} />
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiStat
          label="Total products"
          value={totalCount ?? 0}
          caption={`${monthCount ?? 0} added this month`}
          icon={Package01Icon}
        />
        <KpiStat
          label="Live listings"
          value={liveCount ?? 0}
          caption={
            "Visible to buyers"
          }
          icon={ShieldCheckIcon}
        />
        <KpiStat
          label="Awaiting review"
          value={pendingCount ?? 0}
          caption="With our moderation team"
        />
        <KpiStat
          label="Needs changes"
          value={rejectedCount ?? 0}
          caption="Fix and resubmit"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-7">
        <AttentionPanel
          title="Needs attention"
          description="Actionable items for your business."
          items={attention}
          className="lg:col-span-4"
        />
        <div className="flex flex-col gap-4 lg:col-span-3">
          <ProfileCompletionCard
            score={checklist.score}
            items={checklist.items}
          />
        </div>
      </div>

      <Card className="!gap-0 !pb-0">
        <CardHeader className="flex w-full flex-row items-center justify-between gap-2 border-b border-border">
          <div className="grid gap-0.5">
            <CardTitle>Recent orders</CardTitle>
            <CardDescription>
              The latest orders placed with your business.
            </CardDescription>
          </div>
          <Button
            render={<Link href="/supplier/dashboard/orders" />}
            nativeButton={false}
            variant="outline"
            size="sm"
            className="[&_svg]:size-3.5"
          >
            View all
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              strokeWidth={2}
              className="size-3.5"
            />
          </Button>
        </CardHeader>
        <CardContent className="!px-0">
          {!recentOrders || recentOrders.length === 0 ? (
            <Empty className="!border-0">
              <EmptyTitle>No orders yet</EmptyTitle>
              <EmptyDescription>
                Orders from your storefront will appear here.
              </EmptyDescription>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Buyer</TableHead>
                  <TableHead className="hidden sm:table-cell">Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Payment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentOrders.map((order) => {
                  const delivery = order.delivery as
                    | { fullName?: string }
                    | null
                  const quotations = order.quotations as
                    | { status: string; version: number; total: number }[]
                    | undefined
                  const amount = orderAmount(
                    order.subtotal,
                    quotations,
                    order.gst_amount,
                    order.wallet_amount
                  )
                  return (
                    <TableRow key={order.id}>
                      <TableCell>
                        <Link
                          href={`/supplier/dashboard/orders/${order.id}`}
                          className="text-sm font-semibold tracking-tight tabular-nums hover:text-primary hover:underline"
                        >
                          {order.reference}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-40 truncate text-sm">
                        {delivery?.fullName ?? "—"}
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">
                        {formatDate(order.created_at)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatRupees(amount)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status="order" value={order.status} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status="payment"
                          value={order.payment_status}
                        />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="!gap-0 !pb-0">
        <CardHeader className="flex w-full flex-row items-center justify-between gap-2 border-b border-border">
          <div className="grid gap-0.5">
            <CardTitle>Recent products</CardTitle>
            <CardDescription>
              Your latest listings and their status.
            </CardDescription>
          </div>
          {verified ? (
            <Button
              render={<Link href="/supplier/dashboard/products" />}
              nativeButton={false}
              variant="outline"
              size="sm"
              className="[&_svg]:size-3.5"
            >
              View all
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                strokeWidth={2}
                className="size-3.5"
              />
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="!px-0">
          {!recent || recent.length === 0 ? (
            <Empty className="!border-0">
              <EmptyTitle>No products yet</EmptyTitle>
              <EmptyDescription>
                {verified
                  ? "Create your first listing to start selling."
                  : "Products unlock once your business is verified."}
              </EmptyDescription>
              {verified ? (
                <Button
                  render={<Link href="/supplier/dashboard/products/new" />}
                  nativeButton={false}
                >
                  <HugeiconsIcon icon={Add01Icon} strokeWidth={2} />
                  Add product
                </Button>
              ) : null}
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="hidden sm:table-cell">Price</TableHead>
                  <TableHead className="hidden md:table-cell">MOQ</TableHead>
                  <TableHead className="hidden md:table-cell">Stock</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Created
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link
                        href={`/supplier/dashboard/products/${p.id}/edit`}
                        className="block max-w-64 truncate font-medium hover:underline"
                      >
                        {p.title}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden tabular-nums sm:table-cell">
                      ₹{recentPricing.get(p.id)?.customer_price ?? 0} / {p.unit}
                    </TableCell>
                    <TableCell className="hidden tabular-nums md:table-cell">
                      {p.moq}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {stockLabel(p.stock_qty)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status="product" value={p.status} />
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">
                      {formatDate(p.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
