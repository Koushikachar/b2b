import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { getAuthUser } from "@/lib/auth/session"
import { getWallet } from "@/lib/buyer/account-queries"
import { getBuyerOrders } from "@/lib/buyer/order-history"
import { formatMoney } from "@/lib/format"
import { ORDER_STATUS_LABELS } from "@/lib/orders/lifecycle"
import { createClient } from "@/lib/supabase/server"
import { shopForOrder } from "@/shops/shared/slugs"

/** An order's stages as a seller thinks of them. */
const STAGES = [
  { label: "To pack", statuses: ["new", "quoted", "confirmed", "processing"], href: "/orders?status=active" },
  { label: "Shipped", statuses: ["shipped"], href: "/orders?status=active" },
  { label: "Delivered", statuses: ["delivered"], href: "/orders?status=delivered" },
]

/** Top of the Dropship home: credits, orders by stage and the latest orders. Visitors see what Dropship is. */
export async function SellerPanel() {
  const supabase = await createClient()
  const user = await getAuthUser(supabase)
  if (!user) return <Welcome />

  const [{ balance }, all] = await Promise.all([getWallet(supabase, user.id, 0, "credits"), getBuyerOrders(supabase, user.id)])
  const orders = all.filter((order) => shopForOrder(order.reference) === "dropshopping")

  return (
    <section aria-label="Your Dropship account" className="mx-auto grid w-full max-w-7xl gap-3 px-4 pt-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex flex-col justify-between gap-4 rounded-xl bg-brand-navy p-4 text-white sm:p-5">
        <div>
          <p className="text-sm text-white/70">Your credits</p>
          <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">{formatMoney(balance, true)}</p>
          <p className="mt-1 text-xs text-white/70">1 credit = ₹1. Orders are paid from here.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* A full page load, not a Link: the payment window needs that page's own security headers (next.config.ts). */}
          <Button nativeButton={false} render={<a href="/dropship/credits" />}>Recharge</Button>
          <Link href="/orders" className="inline-flex min-h-9 items-center text-sm font-semibold underline-offset-4 hover:underline">My orders</Link>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-2.5">
          {STAGES.map((stage) => (
            <Link key={stage.label} href={stage.href} className="press rounded-lg bg-brand-50 p-3 hover:bg-brand-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <span className="block text-2xl font-bold tracking-tight tabular-nums">{orders.filter((order) => stage.statuses.includes(order.status)).length}</span>
              <span className="text-xs text-muted-foreground">{stage.label}</span>
            </Link>
          ))}
        </div>
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No Dropship orders yet. When a customer buys from you, place the order here with their address.</p>
        ) : (
          <ul className="divide-y divide-border">
            {orders.slice(0, 2).map((order) => (
              <li key={order.id}>
                <Link href={`/orders/${order.id}`} className="flex min-h-10 items-center gap-3 text-sm hover:text-primary">
                  <span className="min-w-0 flex-1 truncate font-medium tabular-nums">{order.reference}</span>
                  <span className="text-muted-foreground">{ORDER_STATUS_LABELS[order.status]}</span>
                  <span className="font-semibold tabular-nums">{formatMoney(order.total, true)}</span>
                  <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function Welcome() {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 pt-3">
      <div className="rounded-xl bg-brand-navy p-5 text-white sm:p-8">
        <h2 className="max-w-xl text-2xl leading-tight font-bold tracking-tight text-balance sm:text-3xl">Sell online without buying stock</h2>
        <p className="mt-2 max-w-xl text-sm text-white/75 sm:text-base">
          Choose a product, sell it at your own price, and we pack and ship each order from Rajkot. No minimum order.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button nativeButton={false} render={<Link href="/auth/login?next=/dropship" />}>Start selling</Button>
          <a href="#all-products" className="inline-flex min-h-9 items-center text-sm font-semibold underline-offset-4 hover:underline">See the products</a>
        </div>
      </div>
    </section>
  )
}
