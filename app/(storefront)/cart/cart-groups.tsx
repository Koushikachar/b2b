"use client"

import { ShopLink } from "@/components/storefront/shop-link"
import { useCallback, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { WhatsappIcon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { publicTransformedImageUrl } from "@/lib/storage"
import {
  cartWithChanges,
  gstIncludedAmounts,
  type CartSupplierGroup,
} from "@/lib/buyer/cart"
import { formatMoney } from "@/lib/format"
import { d2hWhatsappLink } from "@/lib/orders/whatsapp-link"
import { useCredits } from "@/components/layout/storefront-data"
import { priceWithGst } from "@/shops/package/sizes-and-prices"
import {
  CartCouponBox,
  type AppliedCoupon,
} from "@/components/storefront/cart-coupon-box"
import { GUEST_CART_LOGIN } from "@/lib/guest-cart"
import { CartLineControls } from "./cart-line-controls"

/**
 * Cart grouped by supplier, each with its own coupon box. Applied discounts
 * are summed into the order summary; the minimum-order gate still reads the
 * pre-discount subtotal, and checkout revalidates every code.
 */
export function CartGroups({
  groups,
  savedCoupons,
  unavailableCount,
  minOrderValue,
  storeSlug,
  packs = false,
  guest = false,
}: {
  groups: CartSupplierGroup[]
  /** Persisted coupon codes by supplier, hydrated into each box on load. */
  savedCoupons: Record<string, string>
  unavailableCount: number
  /** This shop's minimum order. */
  minOrderValue: number
  /** This shop, named in the WhatsApp question. */
  storeSlug: string
  /** Package: every line is a pack, with no minimum quantity. */
  packs?: boolean
  /** Not logged in: no coupons, and logging in comes before the checkout. */
  guest?: boolean
}) {
  const credits = useCredits()
  const money = (value: number) => formatMoney(value, credits)
  const [applied, setApplied] = useState<Record<string, AppliedCoupon>>({})

  const onDiscountChange = useCallback(
    (supplierId: string, quote: AppliedCoupon | null) => {
      setApplied((prev) => {
        if (!quote) {
          if (!(supplierId in prev)) return prev
          const next = { ...prev }
          delete next[supplierId]
          return next
        }
        if (
          prev[supplierId]?.code === quote.code &&
          prev[supplierId]?.discount === quote.discount
        ) {
          return prev
        }
        return { ...prev, [supplierId]: quote }
      })
    },
    []
  )

  // Quantities tapped but not back from the server yet (0 = removed): priced here with the
  // server's own rules, so the totals move with the tap.
  const [changed, setChanged] = useState<Record<string, number>>({})
  const [saving, setSaving] = useState<string[]>([])
  const [seen, setSeen] = useState(groups)
  if (seen !== groups) {
    // The server's cart is here: forget every change it already holds.
    setSeen(groups)
    const held = new Map(groups.flatMap((group) => group.lines.map((line) => [line.cartItemId, line.quantity] as const)))
    setChanged((now) => Object.fromEntries(Object.entries(now).filter(([id, quantity]) => held.has(id) && held.get(id) !== quantity)))
  }
  const onChange = useCallback((id: string, quantity: number | null) => {
    setChanged((now) => {
      const next = { ...now }
      if (quantity === null) delete next[id]
      else next[id] = quantity
      return next
    })
  }, [])
  const onSaving = useCallback((id: string, busy: boolean) => {
    setSaving((now) => (busy ? [...new Set([...now, id])] : now.filter((other) => other !== id)))
  }, [])
  const { lines, subtotal, meetsMinimum, shortfall } = cartWithChanges(groups.flatMap((group) => group.lines), changed, minOrderValue)

  const savings = Math.min(subtotal, groups.reduce(
    (sum, group) => sum + (applied[group.supplierId]?.discount ?? 0),
    0
  ))
  // Package prices already have GST in them; the other shops add it at checkout.
  const withGst = gstIncludedAmounts(lines, subtotal, savings)
  const shown = packs
    ? { subtotal: withGst.products, savings: withGst.discount, total: withGst.total }
    : { subtotal, savings, total: subtotal - savings }
  const progress = minOrderValue > 0 ? Math.min(100, Math.round((subtotal / minOrderValue) * 100)) : 100

  return (
    <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* min-w-0: a long product name must not stretch the column past the phone screen. */}
      <div className="flex min-w-0 flex-col gap-5">
        {unavailableCount > 0 && (
          <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            {unavailableCount} item{unavailableCount > 1 ? "s were" : " was"}{" "}
            removed because {unavailableCount > 1 ? "they are" : "it is"} no
            longer available.
          </p>
        )}
        {groups.map((group) => (
          <section key={group.supplierId} aria-label="Cart items">
            <div className="flex flex-col gap-3">
              {lines.filter((line) => (line.supplierId ?? "unknown") === group.supplierId).map((line) => (
                <Card key={line.cartItemId} className="rounded-lg p-4">
                  <div className="flex gap-3">
                    <ShopLink
                      href={`/products/${line.productId}`}
                      aria-label={`View ${line.title}`}
                      className="relative size-20 shrink-0 press overflow-hidden rounded-md border border-border bg-muted"
                    >
                      {line.imagePath ? (
                        <Image
                          src={publicTransformedImageUrl(
                            "product_images",
                            line.imagePath,
                            { width: 160, height: 160 },
                          )}
                          alt={line.title}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                          No image
                        </div>
                      )}
                    </ShopLink>
                    <div className="min-w-0 flex-1">
                      <ShopLink
                        href={`/products/${line.productId}`}
                        className="line-clamp-2 text-sm font-semibold hover:text-primary"
                      >
                        {line.title}
                      </ShopLink>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {money(packs ? priceWithGst(line.unitPrice, line.gstRate) : line.unitPrice)} / {packs ? "pack, GST included" : `${line.unit} · MOQ: ${line.moq}`}
                      </p>
                      {line.stockQty > 0 && line.quantity > line.stockQty && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Only {line.stockQty} in stock
                        </p>
                      )}
                      {line.quantity < line.moq && (
                        <p className="mt-0.5 text-xs font-medium text-warning">
                          Minimum order is {line.moq} {line.unit} — increase the
                          quantity.
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <CartLineControls
                          cartItemId={line.cartItemId}
                          quantity={line.quantity}
                          moq={line.moq}
                          onChange={onChange}
                          onSaving={onSaving}
                        />
                        <p className="text-sm font-bold tabular-nums">
                          {money(packs ? priceWithGst(line.lineTotal, line.gstRate) : line.lineTotal)}
                        </p>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
            {guest ? null : (
            <div className="mt-2">
              <CartCouponBox
                supplierId={group.supplierId}
                fingerprint={JSON.stringify(
                  group.lines.map((line) => [
                    line.cartItemId,
                    line.quantity,
                    line.lineTotal,
                  ])
                )}
                savedCode={savedCoupons[group.supplierId] ?? null}
                onDiscountChange={onDiscountChange}
              />
            </div>
            )}
          </section>
        ))}
      </div>

      {/* Stays put on the right while the product list scrolls (desktop). */}
      <section aria-labelledby="order-summary-title" className="h-fit lg:sticky lg:top-32">
        {/* gap-0: the rows bring their own spacing. */}
        <Card className="gap-0! rounded-lg p-4">
          <h2 id="order-summary-title" className="text-sm font-bold tracking-tight">
            Order summary
          </h2>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Subtotal</span>
            <span className="font-bold tabular-nums">
              {money(shown.subtotal)}
            </span>
          </div>
          {savings > 0 && (
            <>
              <div className="mt-1.5 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Coupon savings</span>
                <span className="font-bold text-success tabular-nums">
                  −{money(shown.savings)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-sm">
                <span className="font-semibold">Total</span>
                <span className="font-bold tabular-nums">
                  {money(shown.total)}
                </span>
              </div>
            </>
          )}
          {/* Package has no minimum. */}
          {minOrderValue > 0 ? (
          <div className="mt-3">
            <div
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progress to minimum cart value"
              className="h-2 overflow-hidden rounded-sm bg-muted"
            >
              <div
                className="h-full bg-primary"
                style={{ width: `${progress}%` }}
              />
            </div>
            {meetsMinimum ? (
              <p className="mt-2 text-xs font-medium text-success">
                Minimum met — you can check out.
              </p>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                Add {money(shortfall)} more to reach the{" "}
                {money(minOrderValue)} minimum.
              </p>
            )}
          </div>
          ) : null}
          {saving.length > 0 && (guest || meetsMinimum) ? (
            // The next page reads the saved cart: wait the moment that takes.
            <Button disabled size="lg" className="mt-4 w-full">
              Saving your cart…
            </Button>
          ) : guest ? (
            <Button size="lg" nativeButton={false} className="mt-4 w-full" render={<Link href={GUEST_CART_LOGIN} />}>
              Log in to order
            </Button>
          ) : meetsMinimum ? (
            <Link href="/checkout" className="mt-4 block">
              <Button size="lg" className="w-full">
                Proceed to Checkout
              </Button>
            </Link>
          ) : (
            <Button disabled size="lg" className="mt-4 w-full">
              {`Checkout · min ${money(minOrderValue)}`}
            </Button>
          )}
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            {packs ? "GST is already included. Nothing is added at checkout." : credits ? "GST is added at checkout. You pay with credits." : "Prices include applicable slabs and are confirmed at checkout."}
          </p>
        </Card>
        <section aria-labelledby="cart-help-title" className="mt-3 rounded-lg border border-whatsapp/30 bg-whatsapp/10 p-4">
          <h2 id="cart-help-title" className="text-sm font-bold tracking-tight">Questions about a product or its price?</h2>
          <p className="mt-1 text-sm text-whatsapp-dark">
            Ask our team before you order. Your product list is already in the message.
          </p>
          <Button
            size="lg"
            nativeButton={false}
            className="mt-3 w-full bg-whatsapp-dark text-white hover:bg-whatsapp-dark/90"
            render={
              <a
                href={d2hWhatsappLink({ storeSlug, cart: lines })}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            <HugeiconsIcon icon={WhatsappIcon} strokeWidth={2} aria-hidden />
            Ask on WhatsApp
          </Button>
        </section>
      </section>
    </div>
  )
}
