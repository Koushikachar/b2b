import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, Download01Icon, ViewIcon } from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { getSupplierContext } from "@/lib/auth/guard";
import { formatRupees } from "@/lib/format";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { OrderItems } from "@/components/orders/order-items";
import { OrderProgress } from "@/components/orders/order-progress";
import { CopyButton } from "@/components/orders/copy-button";
import { TrackParcelLink } from "@/components/orders/track-parcel-link";
import { formatDeliveryLine, type DeliverySnapshot } from "@/lib/orders/delivery";
import { getOrderItemImages } from "@/lib/orders/item-images";
import {
  grossItemsTotal,
  latestAcceptedQuotation,
  orderAmount,
} from "@/lib/orders/quotation";
import type { OrderStatus } from "@/lib/orders/lifecycle";
import { OrderActionsPanel } from "./order-actions-panel";
import { OrderUndoRedo } from "./order-undo-redo";
import { OrderItemsEditor } from "./order-items-editor";
import { RefundSentButton } from "./refund-sent-button";
import { orderStepHistory } from "@/lib/orders/step-history";
import { BuyerDetailsCard, type BuyerDetails } from "@/components/dashboard/buyer-details-card";

export const metadata: Metadata = { title: "Order details" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatDateTime(value: string | null): string {
  if (!value) return "";
  return new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function eventLabel(event: { event: string; data: Record<string, unknown> }): string {
  switch (event.event) {
    case "order_created":
      return "Order placed by the buyer";
    case "status_changed":
      return `Status: ${String(event.data.from)} → ${String(event.data.to)}`;
    case "payment_status_changed":
      return `Payment: ${String(event.data.from)} → ${String(event.data.to)}`;
    case "order_cancelled":
      return event.data.reason
        ? `Order cancelled — ${String(event.data.reason)}`
        : "Order cancelled";
    case "step_undone":
      return `Undid the last change (${String(event.data.from)} → ${String(event.data.to)})`;
    case "step_redone":
      return `Redid the change (${String(event.data.from)} → ${String(event.data.to)})`;
    default:
      return event.event;
  }
}

type OrderRow = {
  id: string;
  buyer_id: string;
  reference: string;
  status: string;
  payment_status: string;
  subtotal: number;
  discount: number;
  /** GST saved at checkout (0 on orders placed before GST was stored). */
  gst_amount: number;
  /** Direct2Hub wallet credit the buyer used at checkout. */
  wallet_amount: number;
  /** Received so far (wallet not counted); null before any payment. */
  paid_amount: number | null;
  /** Owed back to the buyer by hand after the products changed. */
  refund_due: number;
  item_count: number;
  delivery: DeliverySnapshot | null;
  buyer_note: string | null;
  supplier_note: string | null;
  rejection_reason: string | null;
  rejected_at: string | null;
  carrier: string | null;
  tracking_ref: string | null;
  shipment_notes: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  payment_confirmed_by: string | null;
  payment_confirmed_at: string | null;
  payment_claim_reference: string | null;
  payment_claimed_at: string | null;
  created_at: string;
};

type ItemRow = {
  id: string;
  product_id: string | null;
  variant_id: string | null;
  title: string;
  variant_label: string | null;
  unit: string;
  quantity: number;
  unit_price: number;
};

type QuotationRow = {
  id: string;
  version: number;
  status: string;
  subtotal: number;
  delivery_charge: number;
  tax_amount: number;
  total: number;
  note: string | null;
  expires_at: string | null;
  accepted_at: string | null;
  created_at: string;
};

type EventRow = {
  id: string;
  event: string;
  data: Record<string, unknown>;
  actor_id: string | null;
  created_at: string;
};

export default async function SupplierOrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  if (!UUID_RE.test(orderId)) {
    notFound();
  }

  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) {
    redirect(LOGIN_PATH);
  }

  const ctx = await getSupplierContext(supabase, user.id);
  if (!ctx) {
    redirect("/supplier/onboarding");
  }

  // Ownership is enforced here (explicit company scope) and again by RLS.
  // A foreign order id 404s — no data, no confirmation it exists. The child
  // reads are independent of the order row, so they run alongside it.
  const [
    { data: order },
    { data: items },
    { data: events },
    { data: quotations },
    { data: buyerDetails },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, buyer_id, reference, status, payment_status, subtotal, discount, gst_amount, wallet_amount, paid_amount, refund_due, item_count, delivery, buyer_note, supplier_note, rejection_reason, rejected_at, carrier, tracking_ref, shipment_notes, shipped_at, delivered_at, cancelled_at, payment_confirmed_by, payment_confirmed_at, payment_claim_reference, payment_claimed_at, created_at",
      )
      .eq("id", orderId)
      .eq("supplier_id", ctx.companyId)
      .maybeSingle(),
    supabase
      .from("order_items")
      .select("id, product_id, variant_id, title, variant_label, unit, quantity, unit_price")
      .eq("order_id", orderId)
      .order("created_at", { ascending: true }),
    supabase
      .from("order_events")
      .select("id, event, data, actor_id, created_at")
      .eq("order_id", orderId)
      .order("created_at", { ascending: true }),
    supabase
      .from("quotations")
      .select(
        "id, version, status, subtotal, delivery_charge, tax_amount, total, note, expires_at, accepted_at, created_at",
      )
      .eq("order_id", orderId)
      .order("version", { ascending: true }),
    // Buyer name, GSTIN and "what describes you" (view limited to this company's orders).
    supabase
      .from("order_buyer_details")
      .select("full_name, phone, gstin, gst_business_name, gst_address, no_gstin, business_type")
      .eq("order_id", orderId)
      .maybeSingle(),
  ]);

  if (!order) {
    notFound();
  }

  const quoteIds = (quotations ?? []).map((q) => q.id as string);
  const orderItemsForImages = (items ?? []) as unknown as ItemRow[];
  const [{ data: quotationItems }, itemImages] = await Promise.all([
    quoteIds.length > 0
      ? supabase
          .from("quotation_items")
          .select(
            "id, quotation_id, title, variant_label, unit, quantity, unit_price, line_total",
          )
          .in("quotation_id", quoteIds)
      : Promise.resolve({ data: [] as unknown[] }),
    getOrderItemImages(
      supabase,
      orderItemsForImages.map((item) => item.product_id),
    ),
  ]);

  const orderRow = order as unknown as OrderRow;
  const delivery = orderRow.delivery;
  const quoteRows = (quotations ?? []) as unknown as QuotationRow[];
  const acceptedQuote = latestAcceptedQuotation(quoteRows);
  const itemsTotal = grossItemsTotal(orderRow.subtotal, orderRow.discount);
  const amountDue = orderAmount(
    orderRow.subtotal,
    quoteRows,
    orderRow.gst_amount,
    orderRow.wallet_amount,
  );
  const orderItems = orderItemsForImages;
  // Same rule as edit_order_items: before processing starts, no payment claim waiting, no agreed quotation.
  const canEditItems =
    ["new", "confirmed"].includes(orderRow.status) &&
    orderRow.payment_status !== "claimed" &&
    !acceptedQuote &&
    orderItems.every((item) => item.product_id);
  const quoteItemRows = (quotationItems ?? []) as unknown as {
    id: string;
    quotation_id: string;
    title: string;
    variant_label: string | null;
    unit: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[];

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            render={<Link href="/supplier/dashboard/orders" />}
            nativeButton={false}
            variant="outline"
            size="sm"
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
            Orders
          </Button>
          <h1 className="text-xl font-bold tracking-tight tabular-nums">
            {orderRow.reference}
          </h1>
          <StatusBadge status="order" value={orderRow.status} />
          <StatusBadge status="payment" value={orderRow.payment_status} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-1 text-sm text-muted-foreground">
            Placed {formatDateTime(orderRow.created_at)}
          </p>
          <Button
            render={
              <a
                href={`/supplier/dashboard/orders/${orderRow.id}/invoice`}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
            nativeButton={false}
            variant="outline"
            size="sm"
          >
            <HugeiconsIcon icon={ViewIcon} strokeWidth={2} />
            See invoice
          </Button>
          <Button
            render={
              <a
                href={`/supplier/dashboard/orders/${orderRow.id}/invoice?download=1`}
                download
              />
            }
            nativeButton={false}
            size="sm"
          >
            <HugeiconsIcon icon={Download01Icon} strokeWidth={2} />
            Download
          </Button>
        </div>
      </div>

      <Card className="rounded-lg p-4">
        <OrderProgress
          status={orderRow.status as OrderStatus}
          paid={orderRow.payment_status === "paid"}
          cancelledReason={orderRow.rejection_reason}
        />
      </Card>

      <OrderUndoRedo
        orderId={orderRow.id}
        {...orderStepHistory((events ?? []) as unknown as EventRow[], orderRow.wallet_amount, {
          status: orderRow.status,
          paymentStatus: orderRow.payment_status,
        })}
      />

      <OrderActionsPanel
        orderId={orderRow.id}
        status={orderRow.status}
        paymentStatus={orderRow.payment_status}
        hasAcceptedQuote={acceptedQuote !== null}
      />

      <BuyerDetailsCard details={(buyerDetails ?? null) as BuyerDetails | null} deliveryName={delivery?.fullName} />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Buyer + delivery ------------------------------------------------------ */}
        <Card className="gap-3! rounded-lg p-4">
          <CardHeader className="p-0">
            <CardTitle className="text-base">Delivery address</CardTitle>
            <CardDescription>Where to ship this order.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {delivery ? (
              <div className="flex flex-col gap-0.5 text-sm">
                <p className="flex items-center gap-1 font-semibold">
                  {delivery.fullName}
                  <CopyButton value={delivery.fullName} label="name" />
                </p>
                <p className="flex items-center gap-1 text-muted-foreground">
                  {delivery.phone}
                  <CopyButton value={delivery.phone} label="phone number" />
                </p>
                <p className="flex items-start gap-1 text-muted-foreground">
                  <span>{formatDeliveryLine(delivery)}</span>
                  <CopyButton value={formatDeliveryLine(delivery)} label="address" />
                </p>
                {delivery.instructions ? (
                  <p className="text-xs text-muted-foreground">
                    Delivery note: {delivery.instructions}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No delivery address recorded (legacy order).
              </p>
            )}
          </CardContent>
        </Card>

        {/* Money + payment ------------------------------------------------------- */}
        <Card className="rounded-lg p-4">
          <CardHeader className="p-0">
            <CardTitle className="text-base">Amount & payment</CardTitle>
            <CardDescription>
              Buyers pay you directly — the platform never handles money.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="mt-2 flex flex-col gap-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Items subtotal</span>
                <span className="tabular-nums">
                  {formatRupees(itemsTotal)}
                </span>
              </div>
              {Number(orderRow.discount) > 0 ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Coupon discount</span>
                  <span className="tabular-nums">
                    −{formatRupees(Number(orderRow.discount))}
                  </span>
                </div>
              ) : null}
              {!acceptedQuote && Number(orderRow.gst_amount) > 0 ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">GST</span>
                  <span className="tabular-nums">
                    {formatRupees(Number(orderRow.gst_amount))}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-border pt-2">
                <span className="font-medium">
                  {acceptedQuote
                    ? `Agreed total (quotation v${acceptedQuote.version})`
                    : "Total"}
                </span>
                <span className="font-bold tabular-nums">
                  {formatRupees(amountDue)}
                </span>
              </div>
              {orderRow.payment_status === "claimed" ? (
                <div className="mt-2 rounded-md border border-warning/40 bg-warning/10 p-2.5">
                  <p className="text-xs font-semibold text-warning">
                    Buyer submitted a payment claim
                  </p>
                  <p className="mt-1 font-mono text-sm">
                    {orderRow.payment_claim_reference ?? "No reference"}
                  </p>
                  {orderRow.payment_claimed_at ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Submitted {formatDateTime(orderRow.payment_claimed_at)}. Verify it in
                      your bank/UPI, then confirm or report it as not received.
                    </p>
                  ) : null}
                </div>
              ) : null}
              {orderRow.payment_confirmed_at ? (
                <p className="text-xs text-success">
                  Payment confirmed by you on {formatDateTime(orderRow.payment_confirmed_at)}.
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Items ------------------------------------------------------------------- */}
      <Card className="!gap-0 !pb-0 rounded-lg">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
          <div>
            <CardTitle>Items</CardTitle>
            <CardDescription>
              {orderRow.item_count} unit{orderRow.item_count === 1 ? "" : "s"} ordered
            </CardDescription>
          </div>
          {canEditItems ? (
            <OrderItemsEditor
              orderId={orderRow.id}
              initial={orderItems.map((item) => ({
                key: `${item.product_id}:${item.variant_id ?? ""}`,
                productId: item.product_id as string,
                variantId: item.variant_id,
                title: item.title,
                variantLabel: item.variant_label,
                unit: item.unit,
                quantity: item.quantity,
                imageUrl: item.product_id ? (itemImages.get(item.product_id) ?? null) : null,
              }))}
            />
          ) : null}
        </CardHeader>
        <CardContent className="!px-0">
          <OrderItems
            items={orderItems.map((item) => ({
              id: item.id,
              title: item.title,
              variantLabel: item.variant_label,
              unit: item.unit,
              quantity: item.quantity,
              unitPrice: Number(item.unit_price),
              imageUrl: item.product_id
                ? itemImages.get(item.product_id) ?? null
                : null,
            }))}
          />
        </CardContent>
      </Card>

      {/* Summary ---------------------------------------------------------------- */}
      <Card className="rounded-lg p-4">
        <div className="flex flex-col gap-1.5 text-sm">
          <p className="text-sm font-semibold">Summary</p>
          {acceptedQuote ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Items subtotal</span>
                <span className="tabular-nums">
                  {formatRupees(Number(acceptedQuote.subtotal))}
                </span>
              </div>
              {Number(acceptedQuote.delivery_charge) > 0 ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Delivery</span>
                  <span className="tabular-nums">
                    {formatRupees(Number(acceptedQuote.delivery_charge))}
                  </span>
                </div>
              ) : null}
              {Number(acceptedQuote.tax_amount) > 0 ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">GST</span>
                  <span className="tabular-nums">
                    {formatRupees(Number(acceptedQuote.tax_amount))}
                  </span>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-t border-border pt-2">
                <span className="font-medium">
                  Agreed total (quotation v{acceptedQuote.version})
                </span>
                <span className="font-bold tabular-nums">
                  {formatRupees(Number(acceptedQuote.total))}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Items subtotal</span>
                <span className="tabular-nums">
                  {formatRupees(itemsTotal)}
                </span>
              </div>
              {Number(orderRow.discount) > 0 ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Coupon discount</span>
                  <span className="tabular-nums">
                    −{formatRupees(Number(orderRow.discount))}
                  </span>
                </div>
              ) : null}
              {Number(orderRow.gst_amount) > 0 ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">GST</span>
                  <span className="tabular-nums">
                    {formatRupees(Number(orderRow.gst_amount))}
                  </span>
                </div>
              ) : null}
              {Number(orderRow.wallet_amount) > 0 ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Paid from Direct2Hub wallet</span>
                  <span className="tabular-nums">
                    −{formatRupees(Number(orderRow.wallet_amount))}
                  </span>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-t border-border pt-2">
                <span className="font-medium">To collect</span>
                <span className="font-bold tabular-nums">
                  {formatRupees(amountDue)}
                </span>
              </div>
              {Number(orderRow.paid_amount) > 0 && orderRow.payment_status !== "paid" ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Already paid</span>
                    <span className="tabular-nums">{formatRupees(Number(orderRow.paid_amount))}</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold text-warning">
                    <span>Still to collect</span>
                    <span className="tabular-nums">
                      {formatRupees(Math.max(0, Math.round((amountDue - Number(orderRow.paid_amount)) * 100) / 100))}
                    </span>
                  </div>
                </>
              ) : null}
              {Number(orderRow.refund_due) > 0 ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/40 bg-warning/10 p-2.5">
                  <div>
                    <p className="font-semibold text-warning">Refund due {formatRupees(Number(orderRow.refund_due))}</p>
                    <p className="text-xs text-muted-foreground">
                      Send it to the customer by UPI or bank, then mark it as sent.
                    </p>
                  </div>
                  <RefundSentButton orderId={orderRow.id} />
                </div>
              ) : null}
            </>
          )}
        </div>
      </Card>

      {/* Notes + rejections ------------------------------------------------------ */}
      {(orderRow.buyer_note || orderRow.rejection_reason || orderRow.shipment_notes || orderRow.tracking_ref) && (
        <Card className="rounded-lg p-4">
          <div className="flex flex-col gap-3 text-sm">
            {orderRow.buyer_note ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Buyer&apos;s note
                </p>
                <p className="mt-1">{orderRow.buyer_note}</p>
              </div>
            ) : null}
            {orderRow.rejection_reason ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Rejection reason (given {formatDateTime(orderRow.rejected_at)})
                </p>
                <p className="mt-1">{orderRow.rejection_reason}</p>
              </div>
            ) : null}
            {orderRow.shipment_notes || orderRow.tracking_ref ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Shipment
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-1">
                  {[
                    orderRow.carrier,
                    orderRow.tracking_ref,
                    orderRow.shipped_at ? `shipped ${formatDateTime(orderRow.shipped_at)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {orderRow.tracking_ref ? (
                    <>
                      <CopyButton value={orderRow.tracking_ref} label="tracking number" />
                      {" "}<TrackParcelLink trackingRef={orderRow.tracking_ref} />
                    </>
                  ) : null}
                </p>
                {orderRow.shipment_notes ? <p className="mt-1">{orderRow.shipment_notes}</p> : null}
              </div>
            ) : null}
          </div>
        </Card>
      )}

      {/* Quotations -------------------------------------------------------------- */}
      <Card className="!gap-0 !pb-0 rounded-lg">
        <CardHeader className="border-b border-border">
          <CardTitle>Quotations</CardTitle>
          <CardDescription>
            {quoteRows.length === 0
              ? "No quotations yet. If final charges need confirming, send one so the buyer can approve."
              : "Newest revision last. The buyer accepts a specific version."}
          </CardDescription>
        </CardHeader>
        <CardContent className="!px-0">
          {quoteRows.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">No quotations yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Version</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden sm:table-cell">Sent</TableHead>
                  <TableHead className="text-right tabular-nums">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quoteRows.map((quote) => (
                  <TableRow key={quote.id}>
                    <TableCell className="tabular-nums">v{quote.version}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          quote.status === "accepted"
                            ? "success"
                            : quote.status === "rejected"
                              ? "destructive"
                              : quote.status === "expired"
                                ? "warning"
                                : quote.status === "superseded"
                                  ? "outline"
                                  : "secondary"
                        }
                      >
                        {quote.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">
                      {formatDateTime(quote.created_at)}
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums">
                      {formatRupees(Number(quote.total))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {quoteItemRows.length > 0 ? (
            <div className="border-t border-border px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Latest revision lines
              </p>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {quoteItemRows
                  .filter(
                    (item) =>
                      item.quotation_id ===
                      quoteRows[quoteRows.length - 1]?.id,
                  )
                  .map((item) => (
                    <li key={item.id} className="flex justify-between gap-3">
                      <span className="min-w-0 truncate">
                        {item.title}
                        {item.variant_label ? ` — ${item.variant_label}` : ""} ×{" "}
                        {item.quantity} {item.unit}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatRupees(Number(item.line_total))}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Notifications ---------------------------------------------------------- */}

      {/* History ----------------------------------------------------------------- */}
      <Card className="rounded-lg p-4">
        <CardHeader className="p-0">
          <CardTitle className="text-base">History</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            {((events ?? []) as unknown as EventRow[]).map((event) => (
              <li key={event.id} className="flex flex-col">
                <span>{eventLabel(event)}</span>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(event.created_at)}
                </span>
              </li>
            ))}
            {((events ?? []) as unknown as EventRow[]).length === 0 ? (
              <li className="text-muted-foreground">No events recorded.</li>
            ) : null}
          </ul>
        </CardContent>
      </Card>

    </div>
  );
}
