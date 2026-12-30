import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { getSessionUser } from "@/lib/auth/session"
import { getWallet } from "@/lib/buyer/account-queries"
import { formatDateMed, formatMoney } from "@/lib/format"
import { d2hWhatsappLink } from "@/lib/orders/whatsapp-link"
import { razorpayKeyId } from "@/lib/payments/razorpay"
import { createClient } from "@/lib/supabase/server"
import { BuyCredits } from "@/shops/dropship/buy-credits"

export const metadata: Metadata = { title: "Dropship Credits", robots: { index: false, follow: false } }

export default async function CreditsPage() {
  const supabase = await createClient()
  const user = await getSessionUser(supabase)
  if (!user) redirect("/auth/login?next=/dropship/credits")
  const { balance, transactions } = await getWallet(supabase, user.id, 20, "credits")

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-5">
      <Breadcrumbs items={[{ label: "Dropship", href: "/dropship" }, { label: "Credits" }]} />
      <h1 className="mt-2 text-xl font-bold tracking-tight md:text-2xl">Dropship credits</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Dropship orders are paid with these credits. 1 credit = ₹1. Your Direct2Hub wallet is separate: it is for Core and Select.
      </p>

      <Card className="mt-4 gap-1 rounded-lg p-4">
        <p className="text-sm text-muted-foreground">Your balance</p>
        <p className="text-2xl font-bold tabular-nums">{formatMoney(balance, true)}</p>
      </Card>

      <Card className="mt-4 rounded-lg p-4">
        {razorpayKeyId() ? (
          <BuyCredits />
        ) : (
          <>
            <p className="text-sm">Online payment is not open yet. Message us on WhatsApp and we add credits for you.</p>
            <Button
              className="w-full sm:w-fit"
              nativeButton={false}
              render={<a href={d2hWhatsappLink({ storeSlug: "dropshopping" })} target="_blank" rel="noopener noreferrer" />}
            >
              Message us on WhatsApp
            </Button>
          </>
        )}
      </Card>

      {transactions.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-base font-bold tracking-tight">History</h2>
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border bg-card">
            {transactions.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{t.description}</span>
                  <span className="text-xs text-muted-foreground">{formatDateMed(t.createdAt)}</span>
                </span>
                <span className={t.direction === "credit" ? "shrink-0 font-bold text-success tabular-nums" : "shrink-0 font-bold tabular-nums"}>
                  {t.direction === "credit" ? "+" : "−"}{formatMoney(t.amount, true)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Link href="/cart" className="mt-4 inline-block text-sm font-semibold text-primary hover:underline">
        Back to my cart
      </Link>
    </div>
  )
}
