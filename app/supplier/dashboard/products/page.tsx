import { COMPANY_MARGINS, shopMargin } from "@/lib/pricing";
import { productSearchFilter } from "@/lib/supplier/arrange-products";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Package01Icon, Upload01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { getSupplierContext } from "@/lib/auth/guard";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { fetchCustomerPricing } from "@/lib/pricing-data";
import { ProductTable, type ProductRow } from "@/components/dashboard/product-table";
import {
  ProductToolbar,
} from "@/components/dashboard/product-toolbar";
import { AnnounceDialog } from "@/components/dashboard/announce-dialog";
import { ExcelButton } from "@/components/dashboard/excel-button";
import {
  SORT_COLUMNS,
  SORT_KEYS,
  type SortKey,
} from "@/components/dashboard/product-sort";
import { cn } from "cn";

const TABS = [
  { key: "all", label: "All" },
  { key: "approved", label: "Live" },
  { key: "pending", label: "Under review" },
  { key: "rejected", label: "Needs changes" },
  { key: "draft", label: "Drafts" },
  // Products with no GST rate set yet (owner, 2026-12-09); checkout charges 0% GST on them.
  { key: "no_gst", label: "GST missing" },
  // Got an automatic SKU (D2H-…): the partner's own SKU still has to be filled in.
  { key: "d2h_sku", label: "D2H SKU" },
] as const;

const BASE = "/supplier/dashboard/products";
const PER_PAGE = 25;
const AUTOMATIC_SKU = "D2H-%";

type TabKey = (typeof TABS)[number]["key"];
type StatusKey = Exclude<TabKey, "all" | "no_gst" | "d2h_sku">;

const STATUS_KEYS: StatusKey[] = ["approved", "pending", "rejected", "draft"];

function imageUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product_images/${path}`;
}

function categoryName(value: unknown): string | null {
  if (Array.isArray(value)) {
    return (value[0] as { name?: string | null } | undefined)?.name ?? null;
  }
  return (value as { name?: string | null } | null)?.name ?? null;
}

function paginationItems(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const window = new Set([1, total, current - 1, current, current + 1]);
  const items: (number | "…")[] = [];
  let prev = 0;
  for (const n of Array.from(window)
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b)) {
    if (prev && n - prev > 1) items.push("…");
    items.push(n);
    prev = n;
  }
  return items;
}

export default async function SupplierProductsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    q?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;
  const active: TabKey = TABS.some((t) => t.key === params.tab)
    ? (params.tab as TabKey)
    : "all";
  const activeSort: SortKey = SORT_KEYS.includes(params.sort as SortKey)
    ? (params.sort as SortKey)
    : "newest";
  const q = (params.q ?? "").trim();
  const requestedPage = Number(params.page) > 0 ? Math.floor(Number(params.page)) : 1;

  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect(LOGIN_PATH);

  const ctx = await getSupplierContext(supabase, user.id);
  if (!ctx) redirect("/supplier/onboarding");

  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select(`id, kyb_status, ${COMPANY_MARGINS}` as const)
    .eq("id", ctx.companyId)
    .maybeSingle();
  // See app/supplier/dashboard/business/page.tsx: a failed read must not be
  // mistaken for a missing company.
  if (companyError) {
    console.error(
      "Supplier products company query failed:",
      companyError.code,
      companyError.message,
    );
    throw companyError;
  }
  if (!company) redirect("/supplier/onboarding");

  const verified = true;
  // Products are listed per store (D2H Core / D2H Select switcher).
  const { store } = await getDashboardStore();
  // PostgREST filter for this store. Unassigned products (store_id null, e.g.
  // after a store is removed) show under D2H Core so they are never lost.
  const dropship = store?.slug === "dropshopping";
  const storeFilter = store
    ? store.slug === "d2h-core"
      ? `store_id.eq.${store.id},store_id.is.null`
      : `store_id.eq.${store.id}`
    : null;

  const counts: Record<TabKey, number> = {
    all: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
    draft: 0,
    no_gst: 0,
    d2h_sku: 0,
  };

  let countQuery = supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("supplier_id", company.id);
  if (storeFilter) countQuery = countQuery.or(storeFilter);
  if (active === "no_gst") countQuery = countQuery.is("gst_rate", null);
  else if (active === "d2h_sku") countQuery = countQuery.like("seller_sku", AUTOMATIC_SKU);
  else if (active !== "all") countQuery = countQuery.eq("status", active as StatusKey);
  if (q) countQuery = countQuery.or(productSearchFilter(q));

  // Badges, filtered total and the requested page are independent reads. The
  // page query uses `requestedPage`; out-of-range pages redirect below before
  // the rows are used.
  const sort = SORT_COLUMNS[activeSort];
  let dataQuery = supabase
    .from("products")
    .select(
      "id, title, unit, moq, stock_qty, status, is_hidden, rejection_note, source_product_id, category:category_id(name)",
    )
    .eq("supplier_id", company.id);
  if (storeFilter) dataQuery = dataQuery.or(storeFilter);
  if (active === "no_gst") dataQuery = dataQuery.is("gst_rate", null);
  else if (active === "d2h_sku") dataQuery = dataQuery.like("seller_sku", AUTOMATIC_SKU);
  else if (active !== "all") dataQuery = dataQuery.eq("status", active as StatusKey);
  if (q) dataQuery = dataQuery.or(productSearchFilter(q));

  const [statusCounts, { count: noGstCount }, { count: d2hSkuCount }, { count: total }, { data: products }] = await Promise.all([
    Promise.all(
      STATUS_KEYS.map((status) => {
        const q = supabase
          .from("products")
          .select("id", { count: "exact", head: true })
          .eq("supplier_id", company.id)
          .eq("status", status);
        return storeFilter ? q.or(storeFilter) : q;
      }),
    ),
    (() => {
      const q = supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", company.id)
        .is("gst_rate", null);
      return storeFilter ? q.or(storeFilter) : q;
    })(),
    (() => {
      const q = supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("supplier_id", company.id)
        .like("seller_sku", AUTOMATIC_SKU);
      return storeFilter ? q.or(storeFilter) : q;
    })(),
    countQuery,
    dataQuery
      .order(sort.column, { ascending: sort.ascending })
      // Imports can share a timestamp. Keep tied rows stable across pages.
      .order("id", { ascending: sort.ascending })
      .range((requestedPage - 1) * PER_PAGE, requestedPage * PER_PAGE - 1),
  ]);
  STATUS_KEYS.forEach((status, index) => {
    const count = statusCounts[index]?.count ?? 0;
    counts[status] = count;
    counts.all += count;
  });
  counts.no_gst = noGstCount ?? 0;
  counts.d2h_sku = d2hSkuCount ?? 0;

  const pageCount = Math.max(1, Math.ceil((total ?? 0) / PER_PAGE));
  const page = Math.min(Math.max(requestedPage, 1), pageCount);

  const hrefFor = (
    tab: TabKey,
    sortKey: SortKey,
    pageNum: number,
    search: string,
  ) => {
    const sp = new URLSearchParams();
    if (tab !== "all") sp.set("tab", tab);
    if (sortKey !== "newest") sp.set("sort", sortKey);
    if (pageNum > 1) sp.set("page", String(pageNum));
    if (search) sp.set("q", search);
    const qs = sp.toString();
    return qs ? `${BASE}?${qs}` : BASE;
  };

  if (requestedPage !== page) redirect(hrefFor(active, activeSort, page, q));

  const ids = (products ?? []).map((p) => p.id);
  const [pricing, { data: images }, stockResult] = await Promise.all([
    fetchCustomerPricing(
      supabase,
      ids.map((id) => ({ id, margin_pct: shopMargin(company, store) })),
    ),
    ids.length > 0
      ? supabase
          .from("product_images")
          .select("product_id, path")
          .in("product_id", ids)
          .order("sort")
      : Promise.resolve({ data: [] as unknown[] }),
    // Separate read: tolerates a database without `is_out_of_stock` yet.
    ids.length > 0
      ? supabase.from("products").select("id, is_out_of_stock").in("id", ids)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const outOfStock = new Set(
    stockResult.error
      ? []
      : ((stockResult.data ?? []) as { id: string; is_out_of_stock: boolean }[])
          .filter((row) => row.is_out_of_stock)
          .map((row) => row.id),
  );
  const covers = new Map<string, string>();
  for (const img of (images ?? []) as {
    product_id: string;
    path: string;
  }[]) {
    if (!covers.has(img.product_id)) covers.set(img.product_id, img.path);
  }

  const rows: ProductRow[] = (products ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    cover: covers.get(p.id) ? imageUrl(covers.get(p.id)!) : null,
    category: categoryName(p.category),
    rejectionNote: p.rejection_note,
    price: pricing.get(p.id)?.customer_price ?? 0,
    unit: store?.slug === "ecom-package" ? "pack" : p.unit ?? "",
    moq: p.moq,
    stock: Number(p.stock_qty ?? 0),
    status: p.status,
    is_hidden: p.is_hidden ?? false,
    inStock: !outOfStock.has(p.id),
    fromSelect: p.source_product_id != null,
  }));

  const searchActive = Boolean(q) || active !== "all";
  const tableKey = hrefFor(active, activeSort, page, q);
  const rangeFrom = rows.length > 0 ? (page - 1) * PER_PAGE + 1 : 0;
  const rangeTo = (page - 1) * PER_PAGE + rows.length;

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            All products{store ? <span className="text-muted-foreground"> · {store.slug === "ecom-package" ? "Direct2Hub Package" : store.name}</span> : null}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {dropship
              ? "New Select products come here by themselves. What you change here stays in Dropship; Select is not changed."
              : verified
              ? "Manage listings, track approvals and fix returns."
              : "Product tools unlock once your business is verified."}
          </p>
        </div>
        {verified ? (
          <div className="flex flex-wrap items-center gap-2">
            <ExcelButton report="products" query={{ tab: active, q }} />
            <AnnounceDialog />
            {dropship ? null : (
              <Button variant="outline" render={<Link href={`${BASE}/import`} />} nativeButton={false}>
                <HugeiconsIcon icon={Upload01Icon} strokeWidth={2} />
                Import
              </Button>
            )}
            {store?.slug === "d2h-select" ? (
              <Button variant="outline" render={<Link href={`${BASE}/stock`} />} nativeButton={false}>
                <HugeiconsIcon icon={Package01Icon} strokeWidth={2} />
                Update stock
              </Button>
            ) : null}
            <Button render={<Link href={`${BASE}/new`} />} nativeButton={false}>
              <HugeiconsIcon icon={Add01Icon} strokeWidth={2} />
              Add new product
            </Button>
          </div>
        ) : null}
      </div>

      <Card className="!gap-0 !py-0">
        <CardHeader className="border-b border-border px-5 py-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {TABS.map((t) => {
                const activeTab = active === t.key;
                return (
                  <Button
                    key={t.key}
                    render={
                      <Link href={hrefFor(t.key, activeSort, 1, q)} />
                    }
                    nativeButton={false}
                    variant={activeTab ? "default" : "outline"}
                    size="sm"
                  >
                    {t.label}
                    <span className="tabular-nums opacity-75">
                      {counts[t.key]}
                    </span>
                  </Button>
                );
              })}
            </div>
            <ProductToolbar
              baseHref={BASE}
              tab={active}
              q={q}
              sort={activeSort}
            />
          </div>
        </CardHeader>
        <CardContent className="!px-0">
          {rows.length === 0 ? (
            <Empty className={cn("!border-0", searchActive ? "!py-10" : "")}>
              {searchActive ? (
                <>
                  <EmptyTitle>Nothing found</EmptyTitle>
                  <EmptyDescription>
                    No products match your current filters.
                  </EmptyDescription>
                  <Button
                    render={<Link href={BASE} />}
                    nativeButton={false}
                    variant="outline"
                    size="sm"
                  >
                    Clear filters
                  </Button>
                </>
              ) : (
                <>
                  <EmptyTitle>
                    <span className="flex items-center justify-center gap-2">
                      <HugeiconsIcon icon={Package01Icon} strokeWidth={2} />
                      No products yet
                    </span>
                  </EmptyTitle>
                  <EmptyDescription>
                    {verified
                      ? "Create your first draft to get started."
                      : "Products unlock once your business is verified."}
                  </EmptyDescription>
                  {verified ? (
                    <Button
                      render={<Link href={`${BASE}/new`} />}
                      nativeButton={false}
                    >
                      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} />
                      Add new product
                    </Button>
                  ) : null}
                </>
              )}
            </Empty>
          ) : (
            <>
              <ProductTable
                key={tableKey}
                products={rows}
                baseHref={BASE}
                verified={verified}
                credits={dropship}
              />
              <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm tabular-nums text-muted-foreground">
                  Showing {rangeFrom}–{rangeTo} of {total ?? 0}
                </p>
                {pageCount > 1 ? (
                  <Pagination className="sm:justify-end">
                    <PaginationContent>
                      <PaginationItem>
                        {page > 1 ? (
                          <PaginationPrevious
                            href={hrefFor(active, activeSort, page - 1, q)}
                          />
                        ) : (
                          <PaginationPrevious
                            href={hrefFor(active, activeSort, 1, q)}
                            aria-disabled="true"
                            className="pointer-events-none opacity-50"
                          />
                        )}
                      </PaginationItem>
                      {paginationItems(page, pageCount).map((item, index) =>
                        item === "…" ? (
                          <PaginationItem key={`ellipsis-${index}`}>
                            <PaginationEllipsis />
                          </PaginationItem>
                        ) : (
                          <PaginationItem key={item}>
                            <PaginationLink
                              href={hrefFor(active, activeSort, item, q)}
                              isActive={item === page}
                            >
                              {item}
                            </PaginationLink>
                          </PaginationItem>
                        ),
                      )}
                      <PaginationItem>
                        {page < pageCount ? (
                          <PaginationNext
                            href={hrefFor(active, activeSort, page + 1, q)}
                          />
                        ) : (
                          <PaginationNext
                            href={hrefFor(active, activeSort, pageCount, q)}
                            aria-disabled="true"
                            className="pointer-events-none opacity-50"
                          />
                        )}
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                ) : null}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}