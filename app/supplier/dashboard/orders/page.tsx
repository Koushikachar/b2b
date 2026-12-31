import Link from "next/link"
import { redirect } from "next/navigation"
import type { Metadata } from "next"
import {
  Alert01Icon,
  PackageProcessIcon,
  ShoppingCart01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons"
import { PageHeader } from "@/components/layout/page-header"
import { KpiStat } from "@/components/dashboard/kpi-stat"
import { createClient } from "@/lib/supabase/server"
import { getAuthUser } from "@/lib/auth/session"
import { LOGIN_PATH } from "@/lib/auth/paths"
import { getSupplierContext } from "@/lib/auth/guard"
import {
  SupplierOrdersTable,
  type SupplierOrderListItem,
} from "./supplier-orders-table"
import { StatusFilterChip } from "@/components/orders/status-filter-chip"
import { orderAmount } from "@/lib/orders/quotation"
import { orderSearchFilter, orderSearchTerm } from "@/lib/orders/search"
import { parseDashboardRange, resolveRangeBounds } from "@/lib/supplier/analytics"
import { DashboardRangeFilter } from "@/components/dashboard/dashboard-range-filter"
import { ExcelButton } from "@/components/dashboard/excel-button"
import { getDashboardStore } from "@/lib/supplier/dashboard-store"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"

export const metadata: Metadata = { title: "Orders" }

const BASE = "/supplier/dashboard/orders"
const PAGE_SIZE = 15

const ORDER_STATUS_KEYS = [
  "new",
  "quoted",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
] as const
type OrderStatusKey = (typeof ORDER_STATUS_KEYS)[number]

type OrderRow = {
  id: string
  reference: string
  status: string
  payment_status: string
  subtotal: number
  gst_amount: number
  wallet_amount: number | null
  item_count: number
  created_at: string
  updated_at: string
  delivery: { fullName?: string; phone?: string } | null
  quotations?: { status: string; version: number; total: number }[]
}

export default async function SupplierOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; payment?: string; page?: string; q?: string; range?: string }>
}) {
  const params = await searchParams
  const requestedPage = Math.max(1, Math.floor(Number(params.page) || 1))
  const paymentClaimOnly = params.payment === "claimed"
  const search = orderSearchTerm(params.q)
  const range = parseDashboardRange(params.range ?? "lifetime")
  const { from: rangeFrom, to: rangeTo } = resolveRangeBounds(range, new Date())
  // Every link on the page keeps the chosen dates.
  const withRange = (href: string) =>
    range === "lifetime" ? href : `${href}${href.includes("?") ? "&" : "?"}range=${range}`
  const requested = (params.status ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value): value is OrderStatusKey =>
      (ORDER_STATUS_KEYS as readonly string[]).includes(value)
    )

  const supabase = await createClient()
  const user = await getAuthUser(supabase)
  if (!user) {
    redirect(LOGIN_PATH)
  }

  const ctx = await getSupplierContext(supabase, user.id)
  if (!ctx) {
    redirect("/supplier/onboarding")
  }
  const companyId = ctx.companyId

  // The active store's orders only (Core and Select each have their own).
  const { store: activeStore } = await getDashboardStore()
  const inRange = <Q extends { gte: (c: string, v: string) => Q; lt: (c: string, v: string) => Q }>(query: Q): Q => {
    const limited = query.lt("created_at", rangeTo.toISOString())
    return rangeFrom ? limited.gte("created_at", rangeFrom.toISOString()) : limited
  }
  const headCount = () =>
    inRange(
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", companyId)
        .match(activeStore ? { store_id: activeStore.id } : {}),
    )

  let countQuery = headCount()
  if (requested.length === 1) {
    countQuery = countQuery.eq("status", requested[0])
  } else if (requested.length > 1) {
    countQuery = countQuery.in("status", requested)
  }
  if (paymentClaimOnly) {
    countQuery = countQuery.eq("payment_status", "claimed")
  }
  if (search) {
    countQuery = countQuery.or(orderSearchFilter(search))
  }

  // Tab badges and the filtered count are independent aggregates.
  const [
    [
      { count: totalCount },
      { count: awaitingCount },
      { count: quotedCount },
      { count: claimCount },
      { count: processingCount },
      { count: shippedCount },
      { count: deliveredCount },
      { count: cancelledCount },
    ],
    { count: filteredCount, error: countError },
  ] = await Promise.all([
    Promise.all([
      headCount(),
      headCount().eq("status", "new"),
      headCount().eq("status", "quoted"),
      headCount().eq("payment_status", "claimed"),
      headCount().eq("status", "processing"),
      headCount().eq("status", "shipped"),
      headCount().eq("status", "delivered"),
      headCount().eq("status", "cancelled"),
    ]),
    countQuery,
  ])
  if (countError) {
    throw countError
  }

  const totalPages = Math.max(1, Math.ceil((filteredCount ?? 0) / PAGE_SIZE))
  const page = Math.min(requestedPage, totalPages)

  let query = supabase
    .from("orders")
    .select(
      "id, reference, status, payment_status, subtotal, gst_amount, wallet_amount, item_count, created_at, updated_at, delivery, quotations(status, version, total)"
    )
    .eq("supplier_id", companyId)
        .match(activeStore ? { store_id: activeStore.id } : {})
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  query = inRange(query)
  if (requested.length === 1) {
    query = query.eq("status", requested[0])
  } else if (requested.length > 1) {
    query = query.in("status", requested)
  }
  if (paymentClaimOnly) {
    query = query.eq("payment_status", "claimed")
  }
  if (search) {
    query = query.or(orderSearchFilter(search))
  }

  const { data, error } = await query
  if (error) {
    throw error
  }

  const orders: SupplierOrderListItem[] = ((data ?? []) as OrderRow[]).map(
    (order) => ({
      id: order.id,
      reference: order.reference,
      status: order.status,
      paymentStatus: order.payment_status,
      // Amount owed: accepted quotation, else subtotal + GST saved at checkout.
      // Net of wallet credit: the same "To collect" figure as the order page.
      subtotal: orderAmount(order.subtotal, order.quotations, order.gst_amount, order.wallet_amount),
      itemCount: order.item_count,
      buyerName: order.delivery?.fullName ?? null,
      buyerPhone: order.delivery?.phone ?? null,
      createdAt: order.created_at,
      updatedAt: order.updated_at,
    })
  )

  const activeKey = paymentClaimOnly
    ? "payment-claimed"
    : requested.length === 1
      ? requested[0]
      : "all"

  const pageHref = (target: number) => {
    const query = new URLSearchParams()
    if (requested.length > 0) query.set("status", requested.join(","))
    if (paymentClaimOnly) query.set("payment", "claimed")
    if (search) query.set("q", search)
    if (range !== "lifetime") query.set("range", range)
    if (target > 1) query.set("page", String(target))
    const suffix = query.toString()
    return suffix ? `${BASE}?${suffix}` : BASE
  }

  const filters = [
    { key: "all", label: "All orders", href: BASE, count: totalCount ?? 0 },
    {
      key: "new",
      label: "Awaiting review",
      href: `${BASE}?status=new`,
      count: awaitingCount ?? 0,
    },
    {
      key: "quoted",
      label: "Quoted",
      href: `${BASE}?status=quoted`,
      count: quotedCount ?? 0,
    },
    {
      key: "payment-claimed",
      label: "Payment to confirm",
      href: `${BASE}?payment=claimed`,
      count: claimCount ?? 0,
    },
    {
      key: "processing",
      label: "Processing",
      href: `${BASE}?status=processing`,
      count: processingCount ?? 0,
    },
    {
      key: "shipped",
      label: "Shipped",
      href: `${BASE}?status=shipped`,
      count: shippedCount ?? 0,
    },
    {
      key: "delivered",
      label: "Delivered",
      href: `${BASE}?status=delivered`,
      count: deliveredCount ?? 0,
    },
    {
      key: "cancelled",
      label: "Cancelled",
      href: `${BASE}?status=cancelled`,
      count: cancelledCount ?? 0,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader
        title="Orders"
        description="Manage and fulfil your orders."
        actions={
          <div className="flex items-center gap-3">
            <Link
              href="/supplier/dashboard"
              className="text-sm font-medium text-primary hover:underline"
            >
              Back to dashboard
            </Link>
            <ExcelButton
              report="orders"
              query={{ range, status: requested.join(","), payment: paymentClaimOnly ? "claimed" : "", q: search ?? "" }}
            />
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiStat
          label="Total orders"
          value={totalCount ?? 0}
          icon={ShoppingCart01Icon}
          accent="info"
        />
        <KpiStat
          label="Awaiting review"
          value={awaitingCount ?? 0}
          icon={Alert01Icon}
          accent="warning"
          href={`${BASE}?status=new`}
        />
        <KpiStat
          label="Payments to confirm"
          value={claimCount ?? 0}
          icon={Wallet01Icon}
          accent="primary"
          href={`${BASE}?payment=claimed`}
          caption={claimCount ? "Verify buyer claims" : undefined}
        />
        <KpiStat
          label="Processing"
          value={processingCount ?? 0}
          icon={PackageProcessIcon}
          accent="violet"
          href={`${BASE}?status=processing`}
        />
      </div>

      <DashboardRangeFilter
        range={range}
        base={BASE}
        keep={{
          ...(params.status && { status: params.status }),
          ...(paymentClaimOnly && { payment: "claimed" }),
          ...(search && { q: search }),
        }}
      />

      <div className="flex flex-wrap gap-2">
        {filters.map((filter) => (
          <StatusFilterChip
            key={filter.key}
            href={withRange(filter.href)}
            label={filter.label}
            count={filter.count}
            active={activeKey === filter.key}
            layoutId="supplier-orders-filter"
          />
        ))}
      </div>

      <SupplierOrdersTable orders={orders} basePath={BASE} search={search} />

      {totalPages > 1 ? (
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href={pageHref(Math.max(1, page - 1))}
                aria-disabled={page === 1}
                className={page === 1 ? "pointer-events-none opacity-50" : undefined}
              />
            </PaginationItem>
            <PaginationItem>
              <span className="px-2 text-xs text-muted-foreground">
                Page {page} of {totalPages}
              </span>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext
                href={pageHref(Math.min(totalPages, page + 1))}
                aria-disabled={page === totalPages}
                className={
                  page === totalPages ? "pointer-events-none opacity-50" : undefined
                }
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  )
}
