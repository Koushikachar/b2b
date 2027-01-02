import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { BUYER_QUESTIONS } from "@/lib/buyer/questions";
import { getCachedActiveCategories } from "@/lib/storefront-cache";
import { getCustomerAnswers } from "@/lib/supplier/interest-analytics";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { getSupplierContext } from "@/lib/auth/guard";
import { formatDateMed, formatDateTime, formatRupees } from "@/lib/format";
import { orderAmount } from "@/lib/orders/quotation";
import { KpiStat } from "@/components/dashboard/kpi-stat";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { BlockBuyerButton } from "@/components/dashboard/block-buyer-button";
import { Badge } from "@/components/ui/badge";
import { customerLabel } from "@/lib/supplier/customers";
import { blockLabel, canBlockBuyers, isBan } from "@/lib/supplier/platform";
import { CustomerWalletCard } from "@/components/dashboard/customer-wallet-card";
import { getCustomerDetail, getCustomerWallet } from "@/lib/supplier/customer-queries";
import { BuyerDetailsCard, type BuyerDetails } from "@/components/dashboard/buyer-details-card";

const BASE = "/supplier/dashboard/audience";

const EVENT_LABELS: Record<string, string> = {
  view: "Viewed a product",
  cart: "Added to cart",
  order: "Placed an order",
};

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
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

  let detail = null;
  let loadError: string | null = null;
  try {
    detail = await getCustomerDetail(supabase, ctx.companyId, id);
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load the customer.";
  }
  if (!loadError && !detail) {
    notFound();
  }

  // GSTIN and "what describes you": read through one of their orders with this
  // company (order_buyer_details only covers this supplier's own orders).
  const latestOrderId = detail?.orders[0]?.id;
  const buyerId = detail?.customer.buyer_id;
  const [{ data: buyerDetails }, wallet, credits, told, categories] = await Promise.all([
    latestOrderId
      ? supabase
          .from("order_buyer_details")
          .select("full_name, phone, gstin, gst_business_name, gst_address, no_gstin, business_type, phone_verified, marketing_opt_in")
          .eq("order_id", latestOrderId)
          .maybeSingle()
      : { data: null },
    buyerId && canBlockBuyers(ctx) ? getCustomerWallet(supabase, ctx.companyId, buyerId) : null,
    buyerId && canBlockBuyers(ctx) ? getCustomerWallet(supabase, ctx.companyId, buyerId, "credits") : null,
    buyerId ? getCustomerAnswers(supabase, ctx.companyId, buyerId) : null,
    getCachedActiveCategories(),
  ]);

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="truncate text-xl font-bold tracking-tight">
            {detail ? customerLabel(detail.customer) : "Customer"}
          </h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {detail ? (
              <>
                <span>
                  {detail.category === "signedup" ? "Signed up, no order" : detail.category === "new" ? "New" : detail.category === "returning" ? "Returning" : "Imported"}
                </span>
                <span>·</span>
                <span>Customer since {formatDateTime(detail.customer.created_at)}</span>
                {detail.blockedUntil ? <Badge variant="destructive">{blockLabel(detail.blockedUntil, formatDateMed)}</Badge> : null}
              </>
            ) : (
              "Customer profile"
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {detail?.customer.buyer_id && canBlockBuyers(ctx) ? (
          <BlockBuyerButton
            buyerId={detail.customer.buyer_id}
            name={customerLabel(detail.customer)}
            blocked={Boolean(detail.blockedUntil)}
            banned={Boolean(detail.blockedUntil && isBan(detail.blockedUntil))}
          />
        ) : null}
        <Button
          render={<Link href={BASE} />}
          nativeButton={false}
          variant="outline"
          size="sm"
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
          Audience
        </Button>
        </div>
      </div>

      {loadError || !detail ? (
        <Alert variant="destructive">
          <AlertDescription>{loadError ?? "Could not load the customer."}</AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiStat
              label="Total orders"
              value={detail.orderCount}
              caption="Linked orders"
            />
            <KpiStat
              label="Total spending"
              value={formatRupees(detail.totalSales)}
              caption={
                detail.orderCount > 0
                  ? `${formatRupees(Math.round(detail.totalSales / detail.orderCount))} average order`
                  : "No orders yet"
              }
            />
            <Card size="sm" className="!gap-0 !py-0">
              <CardContent className="flex flex-col gap-0.5 py-4">
                <span className="text-xs font-medium text-muted-foreground">Contact</span>
                <span className="truncate text-sm font-semibold tabular-nums">{detail.customer.phone || "No number"}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {[detail.customer.email, detail.customer.city].filter(Boolean).join(" · ") || "—"}
                </span>
              </CardContent>
            </Card>
            <Card size="sm" className="!gap-0 !py-0">
              <CardContent className="flex flex-col gap-0.5 py-4">
                <span className="text-xs font-medium text-muted-foreground">Source</span>
                <span className="text-sm font-semibold capitalize">{detail.customer.source}</span>
                <span className="text-xs text-muted-foreground">
                  {detail.customer.buyer_id ? "Linked account" : "No linked account"}
                </span>
              </CardContent>
            </Card>
          </div>

          <BuyerDetailsCard
            details={
              detail.signup
                ? {
                    full_name: customerLabel(detail.signup),
                    phone: detail.signup.phone || null,
                    gstin: detail.signup.gstin,
                    gst_business_name: null,
                    gst_address: null,
                    no_gstin: null,
                    business_type: detail.signup.businessType,
                    phone_verified: detail.signup.phoneVerified,
                    marketing_opt_in: detail.signup.marketing,
                  }
                : ((buyerDetails ?? null) as BuyerDetails | null)
            }
          />

          {told && (told.categories.length > 0 || Object.keys(told.answers).length > 0) ? (
            <Card size="sm">
              <CardHeader>
                <CardTitle>What they told us</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                  {told.categories.map(({ shop, choices }) => (
                    <div key={shop}>
                      <dt className="text-muted-foreground">Sells most ({shop})</dt>
                      <dd className="font-medium">{choices.map((choice) => (choice === "other" ? "Something else" : (categories.find((c) => c.slug === choice)?.name ?? choice))).join(", ")}</dd>
                    </div>
                  ))}
                  {BUYER_QUESTIONS.filter((question) => told.answers[question.key]).map((question) => (
                    <div key={question.key}>
                      <dt className="text-muted-foreground">{question.short}</dt>
                      <dd className="font-medium">{told.answers[question.key].join(", ")}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          ) : null}

          {credits && buyerId ? (
            <CustomerWalletCard buyerId={buyerId} name={customerLabel(detail.customer)} wallet={credits} account="credits" own={buyerId === user.id} />
          ) : null}
          {wallet && buyerId ? (
            <CustomerWalletCard buyerId={buyerId} name={customerLabel(detail.customer)} wallet={wallet} own={buyerId === user.id} />
          ) : null}

          {detail.addresses.length > 0 ? (
            <Card size="sm">
              <CardHeader>
                <CardTitle>Delivery addresses</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-1.5 text-sm">
                  {detail.addresses.map((address) => (
                    <li key={address}>{address}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-7">
            <Card className="!gap-0 !pb-0 lg:col-span-4">
              <CardHeader className="border-b border-border">
                <CardTitle>Order history</CardTitle>
                <CardDescription>Most recent linked orders.</CardDescription>
              </CardHeader>
              <CardContent className="!px-0">
                {detail.orders.length === 0 ? (
                  <p className="px-5 py-6 text-center text-sm text-muted-foreground">
                    No orders yet — manual and imported records gain history once the buyer orders.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Order</TableHead>
                        <TableHead className="hidden sm:table-cell">Date</TableHead>
                        <TableHead className="text-right tabular-nums">Value</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.orders.map((order) => (
                        <TableRow key={order.id}>
                          <TableCell className="text-xs font-semibold tabular-nums">{order.reference}</TableCell>
                          <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">
                            {formatDateTime(order.created_at)}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatRupees(orderAmount(order.subtotal, order.quotations))}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status="order" value={order.status} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Recent activity</CardTitle>
                <CardDescription>Storefront views and carts.</CardDescription>
              </CardHeader>
              <CardContent>
                {detail.activity.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    No recorded activity yet.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {detail.activity.map((item, index) => (
                      <li key={`${item.created_at}-${index}`} className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate">
                          {EVENT_LABELS[item.event] ?? item.event}
                          {item.productTitle ? (
                            <span className="text-muted-foreground"> · {item.productTitle}</span>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
                          {formatDateTime(item.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
