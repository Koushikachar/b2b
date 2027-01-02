"use client";

import { ShopLink } from "@/components/storefront/shop-link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { publicTransformedImageUrl } from "@/lib/storage";
import { amountLines, gstIncludedLines } from "@/lib/orders/amount-lines";
import { HugeiconsIcon } from "@hugeicons/react";
import { PlusSignIcon, Wallet01Icon } from "@hugeicons/core-free-icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { placeOrder, type CheckoutActionState } from "@/lib/buyer/checkout-actions";
import { recordCheckoutStart } from "@/lib/buyer/checkout-start";
import type { CheckoutPreview } from "@/lib/buyer/checkout-queries";
import type { BuyerAddress } from "@/lib/orders/delivery";
import { formatDeliveryLine } from "@/lib/orders/delivery";
import { COMPANY } from "@/lib/company";
import { formatMoney } from "@/lib/format";
import { gstIncludedAmounts } from "@/lib/buyer/cart";
import { priceWithGst } from "@/shops/package/sizes-and-prices";
import { AddressForm, type AddressDefaults } from "../account/addresses-tab";

const initialState: CheckoutActionState = { ok: false, message: "", orderIds: [] };

export function CheckoutClient({
  preview,
  addresses,
  addressDefaults,
  walletBalance,
  packs = false,
  credits = false,
}: {
  preview: CheckoutPreview;
  addresses: BuyerAddress[];
  /** Prefill for a new address: the account's own name and phone. */
  addressDefaults: AddressDefaults;
  /** Direct2Hub wallet balance; the buyer chooses whether to use it. */
  walletBalance: number;
  /** Package: sold by the pack and delivered free by the packaging partner, not Vyoma Route. */
  packs?: boolean;
  /** Dropship: prices are credits and the whole order is paid from the buyer's balance. */
  credits?: boolean;
}) {
  const money = (value: number) => formatMoney(value, credits);
  const router = useRouter();
  // One request id per checkout attempt: retries after a timeout or double
  // click reuse it, so the server never creates duplicate orders.
  const [requestId] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState(placeOrder, initialState);

  // In the browser, so a prefetched or crawled page is not a started checkout.
  const recorded = useRef(false);
  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    void recordCheckoutStart().catch(() => {});
  }, []);

  const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0];
  const [addressId, setAddressId] = useState(defaultAddress?.id ?? "");
  // Keep the selection valid when an address is added (router.refresh()).
  const selectedId = addresses.some((a) => a.id === addressId) ? addressId : (defaultAddress?.id ?? "");
  const [addOpen, setAddOpen] = useState(false);

  const [useWallet, setUseWallet] = useState(false);
  // Preview only; the server re-reads the balance and applies it per order.
  const missing = credits ? Math.round((preview.grandTotal - Math.max(walletBalance, 0)) * 100) / 100 : 0;
  const walletUse = useWallet && !credits ? Math.min(Math.max(walletBalance, 0), preview.grandTotal) : 0;

  const withGst = gstIncludedAmounts(preview.groups.flatMap((group) => group.lines), preview.subtotal, preview.savings);

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {preview.groups.map((group) => (
          <Card key={group.supplierId} className="gap-0! rounded-lg p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Items</p>
              <Badge variant="secondary">{group.lines.length} item{group.lines.length === 1 ? "" : "s"}</Badge>
            </div>
            <ul className="mt-3 flex flex-col divide-y divide-border">
              {group.lines.map((line) => (
                <li key={line.cartItemId} className="flex items-center gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                  <ShopLink
                    href={`/products/${line.productId}`}
                    aria-label={`View ${line.title}`}
                    className="press relative size-16 shrink-0 overflow-hidden rounded-md border border-border bg-white"
                  >
                    {line.imagePath ? (
                      <Image
                        src={publicTransformedImageUrl("product_images", line.imagePath, { width: 160, height: 160 })}
                        alt=""
                        fill
                        sizes="64px"
                        className="object-contain"
                      />
                    ) : (
                      <span className="flex size-full items-center justify-center text-[10px] text-muted-foreground">
                        No image
                      </span>
                    )}
                  </ShopLink>
                  <div className="min-w-0 flex-1">
                    <ShopLink
                      href={`/products/${line.productId}`}
                      className="line-clamp-2 leading-snug font-medium hover:text-primary"
                    >
                      {line.title}
                    </ShopLink>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {line.quantity} {packs ? (line.quantity === 1 ? "pack" : "packs") : line.unit} × {money(packs ? priceWithGst(line.unitPrice, line.gstRate) : line.unitPrice)}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold tabular-nums">{money(packs ? priceWithGst(line.lineTotal, line.gstRate) : line.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{packs ? "Subtotal, GST included" : "Subtotal"}</span>
                <span className="tabular-nums">
                  {money(packs ? gstIncludedAmounts(group.lines, group.subtotal).total : group.subtotal)}
                </span>
              </div>
              {group.coupon ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Coupon {group.coupon.code}</span>
                  <span className="font-bold text-success tabular-nums">
                    −{money(packs ? gstIncludedAmounts(group.lines, group.subtotal, group.coupon.discount).discount : group.coupon.discount)}
                  </span>
                </div>
              ) : null}
              {group.couponError ? <p className="text-xs text-warning">{group.couponError}</p> : null}
              {packs ? null : (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">GST</span>
                  <span className="tabular-nums">{money(group.gst)}</span>
                </div>
              )}
              <p className="rounded-md bg-success/10 px-2 py-1 text-xs font-medium text-success">
                {packs ? `The price includes ${money(group.gst)} GST. ` : null}
                Eligible businesses can claim 100% GST input credit.
              </p>
              {packs ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Delivery across India</span>
                  <span className="font-bold text-success">Free</span>
                </div>
              ) : (
              <div className="my-1 flex items-center justify-between gap-3 rounded-md bg-success/10 px-2 py-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Image
                    src="/brands/vyoma-route.webp"
                    alt={`${COMPANY.shippingPartner} logo`}
                    width={49}
                    height={32}
                    className="shrink-0 rounded-sm bg-white"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold">Delivery Damage Protection</p>
                    <p className="text-xs text-muted-foreground">
                      By {COMPANY.shippingPartner}, on eligible orders. Terms apply.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-bold text-success tabular-nums">{money(0)} Free</span>
              </div>
              )}
              <div className="flex items-center justify-between">
                <span className="font-semibold">Total</span>
                <span className="font-bold tabular-nums">{money(group.grandTotal)}</span>
              </div>
            </div>
          </Card>
        ))}

        {/* Delivery address (hidden in recordings) ----------------------------- */}
        <Card data-clarity-mask="true" className="gap-0! rounded-lg p-4">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-0">
            <div>
              <CardTitle className="text-base">Delivery address</CardTitle>
              <CardDescription>Your order is delivered to this address.</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => setAddOpen(true)}>
              <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} data-icon="inline-start" />
              Add address
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {addresses.length === 0 ? (
              <Alert className="mt-3">
                <AlertDescription>
                  Add a delivery address to place your order. Your name and phone are filled in —
                  change them if someone else receives it.
                </AlertDescription>
              </Alert>
            ) : (
              <RadioGroup className="mt-3 flex flex-col gap-2" value={selectedId} onValueChange={setAddressId}>
                {addresses.map((address) => (
                  <label
                    key={address.id}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-data-checked:border-primary"
                  >
                    <RadioGroupItem value={address.id} className="mt-0.5" />
                    <div className="min-w-0 text-sm">
                      <span className="font-medium">{address.fullName}</span>{" "}
                      <span className="text-muted-foreground">{address.phone}</span>
                      {address.isDefault ? <Badge className="ml-2">Default</Badge> : null}
                      <p className="text-muted-foreground">{formatDeliveryLine(address)}</p>
                    </div>
                  </label>
                ))}
              </RadioGroup>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Edit or remove addresses in{" "}
              <Link href="/account/addresses" className="underline">
                your address book
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add a delivery address</DialogTitle>
            <DialogDescription>Saved to your address book for next time.</DialogDescription>
          </DialogHeader>
          <AddressForm
            initial={null}
            defaults={addressDefaults}
            hasAddresses={addresses.length > 0}
            onDone={() => {
              setAddOpen(false);
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Summary + place order ---------------------------------------------- */}
      <div className="w-full lg:w-80 lg:shrink-0">
        <Card className="h-fit gap-0! rounded-lg p-4 lg:sticky lg:top-32">
          <p className="text-sm font-semibold">Order summary</p>
          <div className="mt-3 flex flex-col gap-1.5 text-sm">
            {(packs
              ? gstIncludedLines({ total: preview.grandTotal, coupon: withGst.discount, wallet: walletUse })
              : amountLines({ products: preview.subtotal, coupon: preview.savings, wallet: walletUse, gst: preview.gst })
            ).map(
              (line) => (
                <div key={line.label} className="flex items-center justify-between">
                  <span className="text-muted-foreground">{line.label}</span>
                  {line.amount < 0 ? (
                    <span className="font-bold text-success tabular-nums">−{money(-line.amount)}</span>
                  ) : (
                    <span className="tabular-nums">{money(line.amount)}</span>
                  )}
                </div>
              ),
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{packs ? "Delivery" : "Damage protection"}</span>
              <span className="shrink-0 font-bold text-success tabular-nums">{money(0)} Free</span>
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-sm">
            <span className="font-semibold">Total</span>
            <span className="text-base font-bold tabular-nums">
              {money(Math.max(0, preview.grandTotal - walletUse))}
            </span>
          </div>

          {credits ? (
            <div className="mt-3 rounded-lg border border-brand-200 bg-linear-to-r from-brand-50 to-card p-3 text-sm">
              <p className="flex items-center gap-1 font-semibold">
                <HugeiconsIcon icon={Wallet01Icon} strokeWidth={2} className="size-4 text-primary" />
                Your Dropship credits: {money(Math.max(walletBalance, 0))}
              </p>
              {missing > 0 ? (
                <>
                  <p role="status" className="mt-1 text-xs text-muted-foreground">
                    You need {money(missing)} more for this order.
                  </p>
                  <Button className="mt-2 w-full" variant="outline" nativeButton={false} render={<a href="/dropship/credits" />}>
                    Buy credits
                  </Button>
                </>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">After this order: {money(-missing)}</p>
              )}
            </div>
          ) : walletBalance > 0 ? (
            <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg border border-brand-200 bg-linear-to-r from-brand-50 to-card p-3 text-sm">
              <Checkbox
                checked={useWallet}
                onCheckedChange={(checked) => setUseWallet(checked === true)}
                className="mt-0.5"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1 font-semibold">
                  <HugeiconsIcon icon={Wallet01Icon} strokeWidth={2} className="size-4 text-primary" />
                  Use Direct2Hub wallet ({money(walletBalance)})
                </span>
                <span className="block text-xs text-muted-foreground">Optional — keep it for later if you like.</span>
              </span>
            </label>
          ) : null}

          <form action={action} className="mt-4 flex flex-col gap-3">
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="addressId" value={selectedId} />
            {useWallet ? <input type="hidden" name="useWallet" value="on" /> : null}

            <Field>
              <FieldLabel htmlFor="buyerNote">Note for us (optional)</FieldLabel>
              <Textarea
                id="buyerNote"
                name="buyerNote"
                rows={2}
                maxLength={500}
                placeholder="Delivery timing, packaging, invoice needs…"
              />
            </Field>

            {!state.ok && state.message ? (
              <Alert variant="destructive">
                <AlertDescription>{state.message}</AlertDescription>
              </Alert>
            ) : null}

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={pending || !selectedId || !preview.meetsMinimum || missing > 0}
            >
              {pending ? "Placing order…" : "Place order"}
            </Button>
          </form>

          <p className="mt-3 text-xs text-muted-foreground">
            {credits
              ? "Placing the order pays for it with your credits. If the order is cancelled, the credits come back."
              : "No online payment. After we review your order, we contact you to arrange payment."}
          </p>
          {!preview.meetsMinimum ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Add {money(preview.shortfall)} more to reach the {money(preview.minOrderValue)} minimum.
            </p>
          ) : null}
          {preview.unavailableCount > 0 ? (
            <p className="mt-2 text-xs text-warning">
              {preview.unavailableCount} cart item
              {preview.unavailableCount === 1 ? " is" : "s are"} no longer available and won&apos;t be
              ordered.
            </p>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
