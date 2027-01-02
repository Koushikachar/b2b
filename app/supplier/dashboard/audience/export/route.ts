import { istDay, istStamp } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getSupplierContext } from "@/lib/auth/guard";
import { parseDashboardRange, resolveRangeBounds } from "@/lib/supplier/analytics";
import { BUSINESS_TYPES } from "@/lib/buyer/business-type";
import { BUYER_QUESTIONS } from "@/lib/buyer/questions";
import { getQuestionPeople } from "@/lib/supplier/interest-analytics";
import { canAccess } from "@/lib/supplier/permissions";
import { xlsxResponse } from "@/lib/xlsx";
import {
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
 * Download customers as an Excel file, honouring the list page's search, tab, range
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
  if (!canAccess(ctx.role, "all")) return new Response("You cannot open this report.", { status: 403 });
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

    const answered = new Map((await getQuestionPeople(supabase, null, new Date(), Promise.resolve([]))).map((p) => [p.key, p.answers]));
    return await xlsxResponse(`customers-${istDay()}`, [{
      name: "Customers",
      columns: [
        ["Name", 28], ["Mobile Number", 16], ["Email", 30], ["City", 18], ["Total Orders", 12], ["Total Sales", 12], ["Category", 12], ["Source", 10],
        ["Mobile Verified", 14], ["Marketing Allowed", 17], ["Business Type", 34], ["GSTIN", 20], ["Last Address", 50], ["Last Order", 12],
        ...BUYER_QUESTIONS.map((q) => [q.short, q.many ? 40 : 24] as const),
      ],
      rows: rows.map((row) => [
        row.name === "Name not added" ? "" : row.name, row.phone, row.email, row.city, row.orderCount, row.totalSales, row.category, row.source,
        row.phoneVerified ? "Yes" : "No", row.marketing == null ? "" : row.marketing ? "Yes" : "No",
        BUSINESS_TYPES.find((type) => type.value === row.businessType)?.label, row.gstin, row.address,
        row.lastOrderAt ? istStamp(row.lastOrderAt) : "",
        ...BUYER_QUESTIONS.map((q) => (row.buyer_id ? answered.get(row.buyer_id)?.[q.key]?.join(", ") : "")),
      ]),
    }]);
  } catch (error) {
    console.error("Customer export failed:", error);
    return new Response("Could not export customers.", { status: 500 });
  }
}
