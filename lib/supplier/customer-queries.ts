// Supplier audience reads: enriched customer rows shared by the list page,
// the export route and the detail page. Classification and duplicate flags
// come from lib/supplier/customers.ts; order truth stays in orders.
import type { SupabaseClient } from "@supabase/supabase-js";
import { orderAmount } from "@/lib/orders/quotation";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import {
  classifyCustomer,
  matchesSearch,
  type CustomerRow,
  type CustomerTab,
} from "@/lib/supplier/customers";

export type AudienceCustomer = CustomerRow & {
  orderCount: number;
  totalSales: number;
  category: Exclude<CustomerTab, "all">;
  duplicate: boolean;
  /** From their latest order with this supplier; null for added / imported people. */
  lastOrderAt: string | null;
  address: string | null;
  gstin: string | null;
  businessType: string | null;
  phoneVerified: boolean;
  /** Allows marketing messages; null = not known (no order). */
  marketing: boolean | null;
  /** Suspended / banned until then; only Direct2Hub's owner is told. */
  blockedUntil: string | null;
};

type Delivery = { line1?: string; line2?: string; city?: string; state?: string; pincode?: string } | null;

/** "line1, line2, city, state 395006" from an order's delivery address. */
export function deliveryText(d: Delivery): string | null {
  if (!d) return null;
  const place = [d.line1, d.line2, d.city, d.state].map((v) => v?.trim()).filter(Boolean).join(", ");
  return [place, d.pincode].filter(Boolean).join(" ") || null;
}

type SignupRow = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  phone_verified: boolean;
  gstin: string | null;
  business_type: string | null;
  marketing: boolean;
  created_at: string;
  last_login_at: string;
};

/**
 * People who logged in but have not ordered. The database returns rows only to
 * Direct2Hub's own company; every other supplier gets none.
 */
async function getSignups(supabase: SupabaseClient, supplierId: string): Promise<AudienceCustomer[]> {
  const rows = await fetchAllRows<SignupRow>("Audience sign-ups", (offset, limit) =>
    supabase.rpc("platform_signups", { p_company: supplierId }).range(offset, limit),
  );
  return rows.map((row) => ({
    id: row.id,
    supplier_id: supplierId,
    buyer_id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    city: null,
    source: "signup",
    created_at: row.created_at,
    orderCount: 0,
    totalSales: 0,
    category: "signedup",
    duplicate: false,
    lastOrderAt: null,
    address: null,
    gstin: row.gstin,
    businessType: row.business_type,
    phoneVerified: row.phone_verified,
    marketing: row.marketing,
    blockedUntil: null,
  }));
}

/** Who is suspended or banned. Empty for everyone but Direct2Hub's owner. */
async function getBlocks(supabase: SupabaseClient, supplierId: string): Promise<Map<string, string>> {
  const rows = await fetchAllRows<{ buyer_id: string; blocked_until: string }>("Audience blocks", (offset, limit) =>
    supabase.rpc("platform_blocks", { p_company: supplierId }).range(offset, limit),
  );
  return new Map(rows.map((row) => [row.buyer_id, row.blocked_until]));
}

type BuyerInfo = {
  order_id: string;
  gstin: string | null;
  business_type: string | null;
  phone_verified: boolean | null;
  marketing_opt_in: boolean | null;
};

const ROW_COLUMNS =
  "id, supplier_id, buyer_id, name, phone, email, city, source, created_at";

type CustomerOrderRow = {
  id: string;
  buyer_id: string;
  status: string;
  subtotal: number;
  created_at: string;
  delivery: Delivery;
  quotations?: { status: string; version: number; total: number }[] | null;
};

type BuyerStats = { count: number; sales: number; last: CustomerOrderRow };

async function buyerOrderStats(
  supabase: SupabaseClient,
  supplierId: string,
): Promise<Map<string, BuyerStats>> {
  const orders = await fetchAllRows<CustomerOrderRow>(
    "Audience orders",
    (offset, limit) =>
      supabase
        .from("orders")
        .select("id, buyer_id, status, subtotal, created_at, delivery, quotations(status, version, total)")
        .eq("supplier_id", supplierId)
        .order("created_at", { ascending: false })
        .range(offset, limit),
  );
  const stats = new Map<string, BuyerStats>();
  for (const order of orders) {
    if (!order.buyer_id) continue;
    // Newest first, so the first one seen is the latest (cancelled included:
    // it still has their address); only live orders count as sales.
    const entry = stats.get(order.buyer_id) ?? { count: 0, sales: 0, last: order };
    if (order.status !== "cancelled") {
      entry.count += 1;
      entry.sales += orderAmount(order.subtotal, order.quotations);
    }
    stats.set(order.buyer_id, entry);
  }
  return stats;
}

/**
 * All customers in the window (search-applied), enriched with order stats,
 * classification and duplicate flags. Callers filter/sort/paginate.
 */
export async function getAudienceCustomers(
  supabase: SupabaseClient,
  supplierId: string,
  opts: { q: string; from: Date | null; to: Date },
): Promise<AudienceCustomer[]> {
  const [allRows, stats, info, signups, blocks] = await Promise.all([
    fetchAllRows<CustomerRow>("Audience customers", (offset, limit) => {
      let query = supabase
        .from("store_customers")
        .select(ROW_COLUMNS)
        .eq("supplier_id", supplierId)
        .lt("created_at", opts.to.toISOString())
        .order("created_at", { ascending: false })
        .range(offset, limit);
      if (opts.from) {
        query = query.gte("created_at", opts.from.toISOString());
      }
      return query;
    }),
    buyerOrderStats(supabase, supplierId),
    fetchAllRows<BuyerInfo>("Audience buyer details", (offset, limit) =>
      supabase
        .from("order_buyer_details")
        .select("order_id, gstin, business_type, phone_verified, marketing_opt_in")
        .eq("supplier_id", supplierId)
        .order("order_id")
        .range(offset, limit),
    ),
    getSignups(supabase, supplierId),
    getBlocks(supabase, supplierId),
  ]);
  const infoByOrder = new Map(info.map((row) => [row.order_id, row]));
  // Joining two accounts can leave one person with two rows: keep the newest.
  const seen = new Set<string>();
  const rows = allRows.filter((row) => {
    if (!row.buyer_id) return true;
    if (seen.has(row.buyer_id)) return false;
    seen.add(row.buyer_id);
    return true;
  });

  const phoneFreq = new Map<string, number>();
  const emailFreq = new Map<string, number>();
  for (const row of rows) {
    if (row.phone) phoneFreq.set(row.phone, (phoneFreq.get(row.phone) ?? 0) + 1);
    if (row.email) emailFreq.set(row.email.toLowerCase(), (emailFreq.get(row.email.toLowerCase()) ?? 0) + 1);
  }

  const extra = signups.filter((row) => {
    const at = new Date(row.created_at);
    return (
      at < opts.to &&
      (!opts.from || at >= opts.from)
    );
  });

  const customers = rows.map((row): AudienceCustomer => {
    const stat = row.buyer_id ? stats.get(row.buyer_id) : undefined;
    const buyer = stat ? infoByOrder.get(stat.last.id) : undefined;
    const orderCount = stat?.count ?? 0;
    const duplicate =
      (phoneFreq.get(row.phone) ?? 0) > 1 ||
      (row.email ? (emailFreq.get(row.email.toLowerCase()) ?? 0) > 1 : false);
    return {
      ...row,
      orderCount,
      totalSales: stat?.sales ?? 0,
      category: classifyCustomer(row.source, orderCount),
      duplicate,
      lastOrderAt: stat?.last.created_at ?? null,
      address: deliveryText(stat?.last.delivery ?? null),
      gstin: buyer?.gstin ?? null,
      businessType: buyer?.business_type ?? null,
      phoneVerified: buyer?.phone_verified === true,
      marketing: buyer ? buyer.marketing_opt_in === true : null,
      blockedUntil: null,
    };
  });
  // Searched here, not in the query: a comma or bracket would break the query.
  return [...customers, ...extra].filter((row) => matchesSearch(row, opts.q)).map((row) => ({
    ...row,
    blockedUntil: (row.buyer_id && blocks.get(row.buyer_id)) || null,
  }));
}

export type CustomerWallet = {
  balance: number;
  entries: {
    id: string;
    direction: "credit" | "debit";
    amount: number;
    reason: string;
    description: string;
    created_at: string;
  }[];
};

/** A buyer's wallet. The database answers only Direct2Hub's owner. */
export async function getCustomerWallet(
  supabase: SupabaseClient,
  supplierId: string,
  buyerId: string,
  account: "wallet" | "credits" = "wallet",
): Promise<CustomerWallet | null> {
  const { data, error } = await supabase.rpc("platform_wallet", { p_company: supplierId, p_buyer: buyerId, p_account: account });
  if (error) console.error("platform_wallet failed:", error.code, error.message);
  return (data ?? null) as CustomerWallet | null;
}

export type CustomerDetail = {
  customer: CustomerRow;
  /** Set for someone who signed up but has not ordered. */
  signup?: AudienceCustomer;
  blockedUntil?: string | null;
  orderCount: number;
  totalSales: number;
  category: Exclude<CustomerTab, "all">;
  orders: {
    id: string;
    reference: string;
    status: string;
    subtotal: number;
    created_at: string;
    payment_status: string;
    delivery: Delivery;
    quotations?: { status: string; version: number; total: number }[] | null;
  }[];
  /** Every address they had an order sent to, newest first. */
  addresses: string[];
  activity: { event: string; productTitle: string | null; created_at: string }[];
};

/** Single customer with order history + recent storefront activity. */
export async function getCustomerDetail(
  supabase: SupabaseClient,
  supplierId: string,
  customerId: string,
): Promise<CustomerDetail | null> {
  const { data: row, error } = await supabase
    .from("store_customers")
    .select(ROW_COLUMNS)
    .eq("supplier_id", supplierId)
    .eq("id", customerId)
    .maybeSingle();
  if (error) throw new Error(`Audience customer query failed: ${error.message}`);
  if (!row) {
    // Not a customer yet: someone who signed up (Direct2Hub's company only).
    const [signups, blocks] = await Promise.all([getSignups(supabase, supplierId), getBlocks(supabase, supplierId)]);
    const signup = signups.find((s) => s.id === customerId);
    return signup
      ? { customer: signup, signup, orderCount: 0, totalSales: 0, category: "signedup", orders: [], addresses: [], activity: [], blockedUntil: blocks.get(signup.id) ?? null }
      : null;
  }
  const customer = row as CustomerRow;

  let orders: CustomerDetail["orders"] = [];
  let allOrders: CustomerDetail["orders"] = [];
  let addresses: string[] = [];
  let totalOrderCount = 0;
  let activity: CustomerDetail["activity"] = [];
  let blockedUntil: string | null = null;
  if (customer.buyer_id) {
    const [orderRows, { data: eventRows, error: eventsError }, blocks] = await Promise.all([
      fetchAllRows<CustomerDetail["orders"][number]>(
        "Audience customer orders",
        (offset, limit) =>
          supabase
            .from("orders")
            .select("id, reference, status, payment_status, subtotal, created_at, delivery, quotations(status, version, total)")
            .eq("supplier_id", supplierId)
            .eq("buyer_id", customer.buyer_id)
            .order("created_at", { ascending: false })
            .range(offset, limit),
      ),
      supabase
        .from("storefront_events")
        .select("event, product_id, created_at")
        .eq("supplier_id", supplierId)
        .eq("buyer_id", customer.buyer_id)
        .order("created_at", { ascending: false })
        .limit(10),
      getBlocks(supabase, supplierId),
    ]);
    blockedUntil = blocks.get(customer.buyer_id) ?? null;
    if (eventsError) throw new Error(`Audience activity query failed: ${eventsError.message}`);
    totalOrderCount = orderRows.filter((order) => order.status !== "cancelled").length;
    addresses = [...new Set(orderRows.map((order) => deliveryText(order.delivery)).filter((a): a is string => !!a))];
    allOrders = orderRows;
    orders = orderRows.slice(0, 50);
    const events = (eventRows ?? []) as { event: string; product_id: string | null; created_at: string }[];
    const productIds = [...new Set(events.map((e) => e.product_id).filter((id): id is string => !!id))];
    const titles = new Map<string, string>();
    if (productIds.length > 0) {
      const { data: products } = await supabase.from("products").select("id, title").in("id", productIds);
      for (const product of (products ?? []) as { id: string; title: string }[]) {
        titles.set(product.id, product.title);
      }
    }
    activity = events.map((event) => ({
      event: event.event,
      productTitle: event.product_id ? (titles.get(event.product_id) ?? null) : null,
      created_at: event.created_at,
    }));
  }

  const totalSales = allOrders.reduce(
    (sum, order) => (order.status === "cancelled" ? sum : sum + orderAmount(order.subtotal, order.quotations)),
    0,
  );
  return {
    customer,
    orderCount: totalOrderCount,
    totalSales,
    category: classifyCustomer(customer.source, totalOrderCount),
    orders,
    addresses,
    activity,
    blockedUntil,
  };
}
