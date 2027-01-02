import type { SupabaseClient } from "@supabase/supabase-js";
import { getAuthUser } from "@/lib/auth/session";
import { getSupplierContext } from "@/lib/auth/guard";
import { BUYER_QUESTIONS } from "@/lib/buyer/questions";
import { istDay } from "@/lib/format";
import { ORDER_STATUSES, ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, type OrderStatus, type PaymentStatus } from "@/lib/orders/lifecycle";
import { orderAmount } from "@/lib/orders/quotation";
import { orderSearchFilter, orderSearchTerm } from "@/lib/orders/search";
import { COMPANY_MARGINS, shopMargin } from "@/lib/pricing";
import { fetchCustomerPricing } from "@/lib/pricing-data";
import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { parseDashboardRange, resolveRangeBounds, type DashboardRange } from "@/lib/supplier/analytics";
import { productSearchFilter } from "@/lib/supplier/arrange-products";
import type { AccountStore } from "@/lib/supplier/account-stores";
import { deliveryText } from "@/lib/supplier/customer-queries";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { allCustomers, getInterestPeople, getQuestionPeople } from "@/lib/supplier/interest-analytics";
import { getCheckouts, getOpenCarts, type OpenCart } from "@/lib/supplier/open-carts";
import { reachedMinimum } from "@/lib/supplier/cart-reminder";
import { canAccess, type DashboardArea } from "@/lib/supplier/permissions";
import { getViewedProducts } from "@/lib/supplier/viewed-products";
import { getProductAnalytics } from "@/lib/supplier/product-analytics";
import { getSalesAnalytics } from "@/lib/supplier/sales-analytics";
import { getTrafficAnalytics } from "@/lib/supplier/traffic-analytics";
import { xlsxResponse, type XlsxSheet } from "@/lib/xlsx";
import { OTHER_INTEREST, getInterestOptions } from "@/shops/shared/interests";
import { isShopSlug } from "@/shops/shared/slugs";

type Input = { supabase: SupabaseClient; companyId: string; store: AccountStore; params: URLSearchParams; range: DashboardRange };

const chunks = <T,>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

type OrderRow = {
  id: string; reference: string; status: OrderStatus; payment_status: PaymentStatus; subtotal: number; gst_amount: number | null;
  wallet_amount: number | null; created_at: string;
  delivery: { fullName?: string; phone?: string; line1?: string; line2?: string; city?: string; state?: string; pincode?: string } | null;
  quotations?: { status: string; version: number; total: number }[];
};

/** The Orders page with its status, payment, search and date filters: one sheet of orders, one of their products. */
async function orders({ supabase, companyId, store, params }: Input): Promise<XlsxSheet[]> {
  const { from, to } = resolveRangeBounds(parseDashboardRange(params.get("range") ?? "lifetime"), new Date());
  const statuses = (params.get("status") ?? "").split(",").filter((s) => (ORDER_STATUSES as readonly string[]).includes(s));
  const search = orderSearchTerm(params.get("q"));
  const rows = await fetchAllRows<OrderRow>("Order export", (offset, limit) => {
    let query = supabase
      .from("orders")
      .select("id, reference, status, payment_status, subtotal, gst_amount, wallet_amount, created_at, delivery, quotations(status, version, total)")
      .eq("supplier_id", companyId)
      .eq("store_id", store.id)
      .lt("created_at", to.toISOString())
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, limit);
    if (from) query = query.gte("created_at", from.toISOString());
    if (statuses.length > 0) query = query.in("status", statuses);
    if (params.get("payment") === "claimed") query = query.eq("payment_status", "claimed");
    if (search) query = query.or(orderSearchFilter(search));
    return query as unknown as PromiseLike<{ data: OrderRow[] | null; error: { message: string } | null }>;
  });
  type Item = { order_id: string; title: string; variant_label: string | null; quantity: number; unit: string | null; unit_price: number; product: { seller_sku: string | null } | null; variant: { seller_sku: string | null } | null };
  const items: Item[] = [];
  for (const batch of chunks(rows.map((o) => o.id), 100)) {
    items.push(...(await fetchAllRows<Item>("Order item export", (offset, limit) =>
      supabase
        .from("order_items")
        .select("order_id, title, variant_label, quantity, unit, unit_price, product:product_id(seller_sku), variant:variant_id(seller_sku)")
        .in("order_id", batch)
        .order("id")
        .range(offset, limit) as unknown as PromiseLike<{ data: Item[] | null; error: { message: string } | null }>,
    )));
  }
  const byOrder = Map.groupBy(items, (item) => item.order_id);
  return [
    {
      name: "Orders",
      columns: [["Order no", 18], ["Date", 12], ["Status", 24], ["Payment", 20], ["Customer", 26], ["Mobile", 14], ["Address", 50], ["City", 18], ["State", 18], ["PIN code", 10], ["Products price", 14], ["GST", 10], ["Wallet used", 12], ["To collect", 12]],
      rows: rows.map((o) => [
        o.reference, istDay(new Date(o.created_at)), ORDER_STATUS_LABELS[o.status], PAYMENT_STATUS_LABELS[o.payment_status],
        o.delivery?.fullName, o.delivery?.phone, deliveryText(o.delivery), o.delivery?.city, o.delivery?.state, o.delivery?.pincode,
        Number(o.subtotal), Number(o.gst_amount ?? 0), Number(o.wallet_amount ?? 0),
        orderAmount(o.subtotal, o.quotations, o.gst_amount ?? 0, o.wallet_amount ?? 0),
      ]),
    },
    {
      name: "Products in orders",
      columns: [["Order no", 18], ["Date", 12], ["Status", 24], ["SKU", 30], ["Product", 60], ["Quantity", 10], ["Unit", 8], ["Price", 10], ["Total", 12]],
      rows: rows.flatMap((o) =>
        (byOrder.get(o.id) ?? []).map((i) => [
          o.reference, istDay(new Date(o.created_at)), ORDER_STATUS_LABELS[o.status], i.variant?.seller_sku || i.product?.seller_sku,
          i.variant_label ? `${i.title} — ${i.variant_label}` : i.title, Number(i.quantity), i.unit, Number(i.unit_price),
          Math.round(Number(i.quantity) * Number(i.unit_price) * 100) / 100,
        ]),
      ),
    },
  ];
}

type ProductRow = {
  id: string; title: string; seller_sku: string | null; status: string; is_hidden: boolean; is_out_of_stock: boolean; stock_qty: number | null;
  moq: number; unit: string | null; mrp: number | null; gst_rate: number | null; hsn_code: string | null; listed_at: string | null; category: { name: string } | null;
};

/** The Products page's shop, tab and search. */
async function products({ supabase, companyId, store, params }: Input): Promise<XlsxSheet[]> {
  const { data: company, error } = await supabase.from("companies").select(`id, ${COMPANY_MARGINS}` as const).eq("id", companyId).maybeSingle();
  if (error || !company) throw new Error("Product export company query failed");
  const tab = params.get("tab") ?? "all";
  const q = (params.get("q") ?? "").trim();
  const rows = await fetchAllRows<ProductRow>("Product list export", (offset, limit) => {
    let query = supabase
      .from("products")
      .select("id, title, seller_sku, status, is_hidden, is_out_of_stock, stock_qty, moq, unit, mrp, gst_rate, hsn_code, listed_at, category:category_id(name)")
      .eq("supplier_id", companyId)
      // Products without a shop are listed under Core, as on the page.
      .or(store.slug === "d2h-core" ? `store_id.eq.${store.id},store_id.is.null` : `store_id.eq.${store.id}`)
      .order("title")
      .order("id")
      .range(offset, limit);
    if (tab === "no_gst") query = query.is("gst_rate", null);
    else if (tab === "d2h_sku") query = query.like("seller_sku", "D2H-%");
    else if (["approved", "pending", "rejected", "draft"].includes(tab)) query = query.eq("status", tab);
    if (q) query = query.or(productSearchFilter(q));
    return query as unknown as PromiseLike<{ data: ProductRow[] | null; error: { message: string } | null }>;
  });
  const margin = shopMargin(company, store);
  const base = new Map<string, number>();
  const sell = new Map<string, number>();
  const load = async (batch: ProductRow[], margin_pct: number, into: Map<string, number>) => {
    for (const [id, price] of await fetchCustomerPricing(supabase, batch.map((p) => ({ id: p.id, margin_pct })))) into.set(id, price.customer_price);
  };
  // Four batches at a time: Select has over 7,000 products.
  for (const group of chunks(chunks(rows, 200), 4)) {
    await Promise.all(group.flatMap((batch) => [load(batch, 0, base), load(batch, margin, sell)]));
  }
  return [{
    name: "Products",
    columns: [["Product", 60], ["SKU", 32], ["Category", 26], ["Status", 12], ["Shown in shop", 14], ["Stock", 10], ["Base price", 12], ["Buy price", 12], ["MRP", 10], ["Minimum quantity", 16], ["Unit", 8], ["GST %", 8], ["HSN", 12], ["Listed on", 12]],
    rows: rows.map((p) => [
      p.title, p.seller_sku, p.category?.name, p.status === "approved" ? "Live" : p.status, p.is_hidden ? "Hidden" : p.is_out_of_stock ? "Out of stock" : "Yes",
      p.stock_qty, base.get(p.id), sell.get(p.id), p.mrp == null ? null : Number(p.mrp), p.moq, p.unit, p.gst_rate == null ? null : Number(p.gst_rate), p.hsn_code,
      p.listed_at ? istDay(new Date(p.listed_at)) : null,
    ]),
  }];
}

async function sales({ supabase, companyId, store, range }: Input): Promise<XlsxSheet[]> {
  const a = await getSalesAnalytics(supabase, companyId, range, undefined, store.id);
  const shares = (name: string, header: string, list: typeof a.topRegions): XlsxSheet => ({
    name, columns: [[header, 30], ["Sales", 14], ["Share %", 10]], rows: list.map((s) => [s.label, s.sales, s.sharePct]),
  });
  return [
    {
      name: "Summary",
      columns: [["Measure", 34], ["Value", 14], ["Change % to previous period", 28]],
      rows: [
        ["Paid orders", a.totalOrders.value, a.totalOrders.changePct],
        ["Sales without GST", a.grossSales.value, a.grossSales.changePct],
        ["Sales with GST", a.grossSalesWithGst.value, a.grossSalesWithGst.changePct],
        ["Average orders per day", a.avgOrdersPerDay.value, a.avgOrdersPerDay.changePct],
        ["Average order value", a.avgOrderValue.value, a.avgOrderValue.changePct],
        ["Average sales per day", a.avgSalesPerDay.value, a.avgSalesPerDay.changePct],
        ["Returning customers %", a.returningPct.value, a.returningPct.changePct],
        ["Visitors", a.sessions, null],
        ["Visitors who ordered %", a.conversionPct, null],
      ],
    },
    {
      name: "Over time",
      columns: [["Date", 14], ["Orders", 10], ["Sales", 14], ["Visitors who ordered %", 24]],
      rows: a.salesSeries.map((p, i) => [p.label, a.ordersSeries[i]?.orders, p.sales, a.conversionSeries[i]?.rate]),
    },
    shares("Regions", "Region", a.topRegions),
    shares("Sources", "Source", a.topSources),
    shares("Categories", "Category", a.topCategories),
  ];
}

async function traffic({ supabase, companyId, store, range }: Input): Promise<XlsxSheet[]> {
  const a = await getTrafficAnalytics(supabase, companyId, range, undefined, store.id);
  return [
    {
      name: "Summary",
      columns: [["Measure", 34], ["Value", 14], ["Change % to previous period", 28]],
      rows: [
        ["Pages opened", a.totalViews.value, a.totalViews.changePct],
        ["Visitors", a.totalVisitors.value, a.totalVisitors.changePct],
        ["Signed-in customers", a.customerVisitors, null],
        ["Guests", a.totalVisitors.value - a.customerVisitors, null],
        ["Average pages opened per day", a.avgViewsPerDay.value, a.avgViewsPerDay.changePct],
        ["Returning visitors", a.returningVisitors.count, a.returningVisitors.changePct],
      ],
    },
    {
      name: "Over time",
      columns: [["Date", 14], ["Pages opened", 14], ["Visitors", 12]],
      rows: a.viewsSeries.map((p, i) => [p.label, p.views, a.visitorsSeries[i]?.visitors]),
    },
    { name: "Devices", columns: [["Device", 20], ["Pages opened", 14], ["Share %", 10]], rows: a.deviceShares.map((d) => [d.label, d.views, d.sharePct]) },
    { name: "Sources", columns: [["Source", 20], ["Visitors", 12], ["Share %", 10]], rows: a.sourceShares.map((s) => [s.label, s.sessions, s.sharePct]) },
  ];
}

async function soldProducts({ supabase, companyId, store, range }: Input): Promise<XlsxSheet[]> {
  const a = await getProductAnalytics(supabase, companyId, range, undefined, store.id);
  return [
    {
      name: "Products sold",
      columns: [["Product", 60], ["SKU", 32], ["Category", 26], ["Units sold", 12], ["Orders", 10], ["Sales without GST", 18], ["Last sold", 12]],
      rows: [...a.soldProducts].sort((x, y) => y.units - x.units).map((p) => [p.title, p.sku, p.category, p.units, p.orders, p.revenue, istDay(new Date(p.lastSoldAt))]),
    },
    { name: "Over time", columns: [["Date", 14], ["Units sold", 12]], rows: a.unitsSeries.map((p) => [p.label, p.units]) },
  ];
}

/** What customers sell: everyone with their categories, the category totals and the answers to the short questions. */
async function interests({ supabase, companyId, store, params }: Input): Promise<XlsxSheet[]> {
  if (!isShopSlug(store.slug)) throw new Error("Unknown shop");
  const { from, to } = resolveRangeBounds(parseDashboardRange(params.get("range") ?? "lifetime"), new Date());
  const customers = allCustomers(supabase, companyId);
  const [people, answered, options] = await Promise.all([
    getInterestPeople(supabase, companyId, store.id, from, to, customers), getQuestionPeople(supabase, from, to, customers), getInterestOptions(store.slug),
  ]);
  const nameOf = (value: string) => (value === OTHER_INTEREST ? "Something else" : (options.find((o) => o.value === value)?.label ?? value.replaceAll("-", " ")));
  const counts = new Map<string, number>();
  for (const person of people) for (const choice of person.choices) counts.set(choice, (counts.get(choice) ?? 0) + 1);
  return [
    {
      name: "Who sells what",
      columns: [["Person", 28], ["Mobile", 14], ["City", 18], ["Categories", 60], ["They also wrote", 30], ["Answered on", 12]],
      rows: people.map((p) => [p.name ?? "Guest", p.phone, p.city, p.choices.map(nameOf).join(", "), p.other, istDay(new Date(p.answeredAt))]),
    },
    { name: "Categories", columns: [["Category", 30], ["People", 10]], rows: [...counts].sort((a, b) => b[1] - a[1]).map(([value, count]) => [nameOf(value), count]) },
    {
      name: "Questions",
      columns: [["Person", 28], ["Mobile", 14], ["City", 18], ...BUYER_QUESTIONS.map((q) => [q.short, q.many ? 40 : 24] as const)],
      rows: answered.map((p) => [p.name ?? "No name yet", p.phone, p.city, ...BUYER_QUESTIONS.map((q) => p.answers[q.key]?.join(", "))]),
    },
  ];
}

/** Every product looked at or put in a cart, most viewed first. */
async function viewedProducts({ supabase, companyId, store, range }: Input): Promise<XlsxSheet[]> {
  const list = await getViewedProducts(supabase, companyId, range, store.id);
  return [{
    name: "Most viewed",
    columns: [["Place", 8], ["Product", 60], ["SKU", 32], ["Views", 10], ["People who viewed", 18], ["Times added to cart", 18], ["People who added", 18], ["Can be ordered", 14]],
    rows: list.map((p, i) => [i + 1, p.title, p.sku, p.views, p.viewers, p.adds, p.adders, p.inStock ? "Yes" : "No"]),
  }];
}

const carts = (input: Input) => cartSheets(input, false);
const checkouts = (input: Input) => cartSheets(input, true);

/** Open carts or started checkouts: one sheet of customers, one of their products. */
async function cartSheets({ supabase, companyId, store, range }: Input, started: boolean): Promise<XlsxSheet[]> {
  const { from, to } = resolveRangeBounds(range, new Date());
  const [list, { data: rules }] = await Promise.all([
    (started ? getCheckouts : getOpenCarts)(supabase, companyId, store.id, from, to),
    supabase.from("stores").select("min_order_value").eq("id", store.id).single(),
  ]);
  const minimum = Number(rules?.min_order_value ?? 0);
  const orderColumn = started ? ([["Order", 20]] as const) : [];
  const orderCell = (c: OpenCart) => (started ? [c.orderReference ?? "Not ordered"] : []);
  const name = (cart: OpenCart) => (cart.name === "Name not added" ? "" : cart.name);
  return [
    {
      name: "Customers",
      columns: [["Name", 28], ["Mobile", 14], ["City", 18], ["Products", 10], ["Cart value without GST", 22], [started ? "Checkout" : "Last change", 12], ["Minimum order reached", 20], ...orderColumn, ["Messages allowed", 17], ["Products and quantities", 90]],
      rows: list.map((c) => [name(c), c.phone, c.city, c.items.length, c.value, istDay(new Date(c.updatedAt)), reachedMinimum(c, minimum) ? "Yes" : "No", ...orderCell(c), c.marketing ? "Yes" : "No", c.items.map((i) => `${i.title} × ${i.quantity}`).join("; ")]),
    },
    {
      name: started ? "Products in checkouts" : "Products in carts",
      columns: [["Name", 28], ["Mobile", 14], ["Product", 60], ["SKU", 30], ["Quantity", 10], ["Total without GST", 18], ["Can be ordered", 14]],
      rows: list.flatMap((c) => c.items.map((i) => [name(c), c.phone, i.title, i.sku, i.quantity, i.total, i.inStock ? "Yes" : "No"])),
    },
  ];
}

const REPORTS: Record<string, { area: DashboardArea; build: (input: Input) => Promise<XlsxSheet[]> }> = {
  orders: { area: "orders", build: orders },
  products: { area: "products", build: products },
  sales: { area: "all", build: sales },
  traffic: { area: "all", build: traffic },
  carts: { area: "all", build: carts },
  checkouts: { area: "all", build: checkouts },
  "most-viewed": { area: "all", build: viewedProducts },
  "sold-products": { area: "all", build: soldProducts },
  "what-customers-sell": { area: "all", build: interests },
};

/** A dashboard page as an Excel file, for the shop open in the dashboard and with the page's filters. */
export async function GET(request: Request, { params }: { params: Promise<{ report: string }> }) {
  const { report: name } = await params;
  const report = Object.hasOwn(REPORTS, name) ? REPORTS[name] : null;
  if (!report) return new Response("Not found.", { status: 404 });
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return new Response("Sign in required.", { status: 401 });
  const ctx = await getSupplierContext(supabase, user.id);
  // Team members download only the sections their role opens.
  if (!ctx || !canAccess(ctx.role, report.area)) return new Response("You cannot open this report.", { status: 403 });
  const { store } = await getDashboardStore();
  if (!store) return new Response("Set up a shop first.", { status: 403 });

  const query = new URL(request.url).searchParams;
  try {
    const sheets = await report.build({ supabase, companyId: ctx.companyId, store, params: query, range: parseDashboardRange(query.get("range") ?? undefined) });
    return await xlsxResponse(`${store.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${name}-${istDay()}`, sheets);
  } catch (error) {
    console.error(`Export ${name} failed:`, (error as Error).message);
    return new Response("Could not make the Excel file. Try a shorter period.", { status: 500 });
  }
}
