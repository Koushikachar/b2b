import type { ReactNode } from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { ProductImage } from "@/components/storefront/product-image"
import { Button } from "@/components/ui/button"
import { getAuthUser } from "@/lib/auth/session"
import { getWallet } from "@/lib/buyer/account-queries"
import { getBuyerOrders, type BuyerOrderSummary } from "@/lib/buyer/order-history"
import { formatMoney } from "@/lib/format"
import type { OrderStatus } from "@/lib/orders/lifecycle"
import { publicTransformedImageUrl } from "@/lib/storage"
import { createClient } from "@/lib/supabase/server"
import { cn } from "@/lib/utils"
import { shopForOrder } from "@/shops/shared/slugs"

const STEPS = [
  { title: "You list it", body: "Put a product in your own online store, at your own price." },
  { title: "Your customer orders", body: "Order one piece here, with your customer's address." },
  { title: "We send it", body: "Direct2Hub packs it in Rajkot and ships it to them." },
]

/** How far a parcel has come: 0 packing, 1 shipped, 2 delivered. */
const STAGES = ["Packing", "Shipped", "Delivered"]
const stageOf = (status: OrderStatus) => (status === "delivered" ? 2 : status === "shipped" ? 1 : 0)

/** `product`: the photo on the example parcel, shown until the seller has parcels of their own. */
export type ParcelProduct = { title: string; path: string }

/** Top of the Dropship home: what it is and the seller's credits, beside their parcels on the way. */
export async function SellerPanel({ product }: { product: ParcelProduct | null }) {
  const supabase = await createClient()
  const user = await getAuthUser(supabase)
  if (!user) {
    return (
      <Band
        actions={
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button size="lg" nativeButton={false} render={<Link href="/auth/login?next=/dropship" />}>Start selling</Button>
            <BandLink href="#new-to-list">See what is new</BandLink>
          </div>
        }
        side={product ? <ExampleParcel product={product} /> : null}
      />
    )
  }

  const [{ balance }, all] = await Promise.all([getWallet(supabase, user.id, 0, "credits"), getBuyerOrders(supabase, user.id)])
  const parcels = all.filter((order) => shopForOrder(order.reference) === "dropshopping" && order.status !== "cancelled")

  return (
    <Band
      actions={
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-white/15 pt-4">
          <p className="tabular-nums">
            <span className="block text-xl font-bold">{formatMoney(balance, true)}</span>
            <span className="text-sm text-white/75">1 credit = ₹1</span>
          </p>
          {/* A full page load, not a Link: the payment window needs that page's own security headers (next.config.ts). */}
          <Button size="lg" nativeButton={false} render={<a href="/dropship/credits" />}>Add credits</Button>
          {parcels.length > 0 ? null : <BandLink href="#new-to-list">Find something to list</BandLink>}
        </div>
      }
      side={parcels.length > 0 ? <Parcels parcels={parcels} /> : product ? <ExampleParcel product={product} /> : null}
      steps={parcels.length === 0}
    />
  )
}

function BandLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="inline-flex min-h-11 items-center text-sm font-semibold underline decoration-white/40 underline-offset-4 hover:decoration-white">{children}</a>
}

function Band({ actions, side, steps = true }: { actions: ReactNode; side: ReactNode; steps?: boolean }) {
  return (
    <section className="mt-3 overflow-hidden bg-brand-navy text-white">
      <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-12 lg:py-12">
        <div className="flex flex-col gap-5">
          <h1 className="text-3xl leading-[1.1] font-bold tracking-tight sm:text-4xl lg:text-5xl">
            <span className="block">Your customer orders.</span>
            <span className="block">We send the parcel.</span>
          </h1>
          <p className="max-w-md text-base leading-relaxed text-white/80">
            Sell products online without buying stock. There is no minimum: order one piece when you have sold one.
          </p>
          {actions}
        </div>
        {side}
      </div>
      {steps ? (
        <div className="border-t border-white/15">
          <ol className="mx-auto grid w-full max-w-7xl px-4 py-5 sm:grid-cols-3 sm:gap-8 sm:py-6">
            {STEPS.map((step, i) => (
              // One line from step to step: down the side on phones, across the top from sm up.
              <li key={step.title} className="relative flex gap-3 pb-5 last:pb-0 sm:flex-col sm:pb-0">
                <span aria-hidden className="relative z-10 mt-1 size-3 shrink-0 rounded-full border-2 border-primary bg-brand-navy" />
                {i < STEPS.length - 1 ? (
                  <span aria-hidden className="absolute top-3 left-[5px] h-full w-0.5 bg-primary/60 sm:top-[9px] sm:left-3 sm:h-0.5 sm:w-[calc(100%+2rem)]" />
                ) : null}
                <span>
                  <span className="block font-semibold">{step.title}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-white/75">{step.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  )
}

/** A product with its delivery label: what Dropship does, in one picture. */
function ExampleParcel({ product }: { product: ParcelProduct }) {
  return (
    <div className="relative mx-auto w-full max-w-md pb-20 lg:mr-0">
      <div className="relative ml-auto aspect-[5/4] w-[78%] sm:aspect-square overflow-hidden rounded-lg bg-white">
        <ProductImage
          src={publicTransformedImageUrl("product_images", product.path, { width: 640, height: 640, fit: "contain" })}
          alt={product.title}
          fit="cover"
          priority
          sizes="(min-width: 1024px) 400px, 78vw"
        />
      </div>
      <div className="absolute bottom-0 left-0 w-[68%] rounded-md bg-card p-4 text-foreground shadow-lg sm:p-5">
        <p className="text-sm text-muted-foreground">Deliver to</p>
        <p className="text-lg leading-tight font-bold sm:text-xl">Your customer</p>
        <p className="mt-1 text-sm leading-snug">Their house and street<br />Their city and PIN code</p>
        <div className="mt-3 flex items-end justify-between gap-3 border-t border-dashed border-border pt-3">
          <p className="text-sm leading-snug"><span className="text-muted-foreground">Sent by</span><br /><span className="font-semibold">Direct2Hub, Rajkot</span></p>
          <p className="shrink-0 text-sm font-semibold">1 piece</p>
        </div>
      </div>
    </div>
  )
}

/** The seller's latest parcels, each with how far it has come. */
function Parcels({ parcels }: { parcels: BuyerOrderSummary[] }) {
  const moving = parcels.filter((order) => order.status !== "delivered").length
  return (
    <div className="rounded-lg bg-card p-4 text-foreground sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight">
          {moving === 0 ? "All parcels delivered" : `${moving} ${moving === 1 ? "parcel" : "parcels"} on the way`}
        </h2>
        <Link href="/orders" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:underline">All orders</Link>
      </div>
      <ul className="divide-y divide-border">
        {parcels.slice(0, 3).map((order) => {
          const stage = stageOf(order.status)
          return (
            <li key={order.id}>
              <Link href={`/orders/${order.id}`} className="group block py-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <span className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-semibold group-hover:text-brand-700">{order.buyerName ?? order.reference}</span>
                  <span className="text-muted-foreground tabular-nums">{order.reference}</span>
                  <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </span>
                <span className="mt-2 grid grid-cols-3 gap-1">
                  {STAGES.map((label, i) => (
                    <span key={label} aria-hidden={i !== stage} className={cn("text-xs", i === stage ? "font-semibold" : "text-muted-foreground")}>
                      <span className={cn("mb-1 block h-1.5 rounded-sm", i <= stage ? "bg-primary" : "bg-muted")} />
                      {label}
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
