import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { getSupplierContext } from "@/lib/auth/guard";
import { canAccess } from "@/lib/supplier/permissions";
import { latestAcceptedQuotation } from "@/lib/orders/quotation";
import { renderOrderItemsXlsx } from "@/lib/orders/order-items-xlsx";
import { SELECT_LOGO_PNG_BASE64 } from "@/lib/orders/select-logo";
import {
  renderSupplierBillPdf,
  supplierBillFileName,
  supplierBillRows,
  type SupplierBillItem,
} from "@/lib/orders/supplier-bill";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SKUS = "product:product_id(seller_sku), variant:variant_id(seller_sku)";

type AgreedItem = Omit<SupplierBillItem, "product" | "variant"> & {
  item: Pick<SupplierBillItem, "product" | "variant"> | null;
};
type QuoteRow = { status: string; version: number; total: number; items: AgreedItem[] };

/** Supplier bill PDF (product name, SKU, quantity) for one of the company's own Select orders. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ orderId: string }> },
) {
  const { orderId } = await params;
  if (!UUID_RE.test(orderId)) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const ctx = await getSupplierContext(supabase, user.id);
  // Route handlers skip orders/layout.tsx, so its area guard is repeated here.
  if (!ctx || !canAccess(ctx.role, "orders")) return new Response("Not found", { status: 404 });

  const [{ data: order, error: orderError }, { data: items, error: itemsError }, { data: quotes, error: quotesError }] =
    await Promise.all([
      supabase
        .from("orders")
        .select("reference, created_at, store:store_id!inner(slug)")
        .eq("id", orderId)
        .eq("supplier_id", ctx.companyId)
        .in("store.slug", ["d2h-select", "dropshopping"])
        .maybeSingle(),
      supabase
        .from("order_items")
        .select(`title, variant_label, unit, quantity, ${SKUS}`)
        .eq("order_id", orderId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("quotations")
        .select(`status, version, total, items:quotation_items(title, variant_label, unit, quantity, item:order_item_id(${SKUS}))`)
        .eq("order_id", orderId),
    ]);
  const error = orderError ?? itemsError ?? quotesError;
  if (error) {
    console.error("Supplier bill query failed:", error.code);
    return new Response("Could not create the supplier bill", { status: 500 });
  }
  if (!order) return new Response("Not found", { status: 404 });

  // An agreed quotation can change the quantities, as on the invoice.
  const agreed = latestAcceptedQuotation((quotes ?? []) as unknown as QuoteRow[]);
  const lines = agreed
    ? agreed.items.map(({ item, ...line }) => ({ ...line, product: item?.product ?? null, variant: item?.variant ?? null }))
    : ((items ?? []) as unknown as SupplierBillItem[]);
  const reference = order.reference as string;
  const query = new URL(request.url).searchParams;

  // ?format=xlsx: the same products, SKUs and quantities as an Excel file.
  if (query.get("format") === "xlsx") {
    return new Response(new Uint8Array(await renderOrderItemsXlsx(lines, reference)), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${supplierBillFileName(reference).replace(/\.pdf$/, ".xlsx")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const pdf = await renderSupplierBillPdf(
    supplierBillRows(lines),
    { reference, createdAt: order.created_at as string, storeName: "Direct2Hub Select" },
    Buffer.from(SELECT_LOGO_PNG_BASE64, "base64"),
  );

  // ?download=1 saves the file; otherwise it opens in the browser to view.
  const download = query.get("download") === "1";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${supplierBillFileName(reference)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
