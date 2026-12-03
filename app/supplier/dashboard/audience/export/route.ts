import { istDay } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getSupplierContext } from "@/lib/auth/guard";
import { parseDashboardRange, resolveRangeBounds } from "@/lib/supplier/analytics";
import { BUSINESS_TYPES } from "@/lib/buyer/business-type";
import {
  csvCell,
  filterAudienceByTab,
  filterAudienceByType,
  parseAudienceType,
  parseCustomerSort,
  parseCustomerTab,
  parseSortDirection,
  sortAudience,
} from "@/lib/supplier/customers";
import { getAudienceCustomers } from "@/lib/supplier/customer-queries";

/**
 * Download customers as CSV, honouring the list page's search, tab, range
 * and sort — or an explicit `ids` selection from the table. Scoped to the
 * signed-in supplier's own records.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response("Sign in required.", { status: 401 });
  }

  const ctx = await getSupplierContext(supabase, user.id);
  if (!ctx) {
    return new Response("Supplier onboarding required.", { status: 403 });
  }
  const companyId = ctx.companyId;

  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  const tab = parseCustomerTab(params.get("tab"));
  const range = parseDashboardRange(params.get("range") ?? "lifetime");
  const type = parseAudienceType(params.get("type"));
  const sort = parseCustomerSort(params.get("sort"));
  const dir = parseSortDirection(params.get("dir"));
  const ids = new Set(
    (params.get("ids") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );

  try {
    const { from, to } = resolveRangeBounds(range, new Date());
    const customers = await getAudienceCustomers(supabase, companyId, { q, from, to });
    let rows = filterAudienceByTab(filterAudienceByType(customers, type), tab);
    if (ids.size > 0) {
      rows = rows.filter((row) => ids.has(row.id));
    }
    rows = sortAudience(rows, sort, dir);

    const lines = [
      "Name,Mobile Number,Email,City,Total Orders,Total Sales,Category,Source,Mobile Verified,Marketing Allowed,Business Type,GSTIN,Last Address,Last Order",
      ...rows.map((row) =>
        [
          csvCell(row.name === "Name not added" ? "" : row.name),
          csvCell(row.phone),
          csvCell(row.email),
          csvCell(row.city),
          csvCell(row.orderCount),
          csvCell(row.totalSales),
          csvCell(row.category),
          csvCell(row.source),
          row.phoneVerified ? "Yes" : "No",
          row.marketing == null ? "" : row.marketing ? "Yes" : "No",
          csvCell(BUSINESS_TYPES.find((type) => type.value === row.businessType)?.label),
          csvCell(row.gstin),
          csvCell(row.address),
          row.lastOrderAt ? istDay(new Date(row.lastOrderAt)) : "",
        ].join(","),
      ),
    ];
    const stamp = istDay();
    return new Response(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="customers-${stamp}.csv"`,
      },
    });
  } catch (error) {
    console.error("Customer export failed:", error);
    return new Response("Could not export customers.", { status: 500 });
  }
}
