import { HugeiconsIcon } from "@hugeicons/react"
import { Wallet01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { getAuthUser } from "@/lib/auth/session"
import { getWallet } from "@/lib/buyer/account-queries"
import { formatMoney } from "@/lib/format"
import { createClient } from "@/lib/supabase/server"

/** Top of the Dropship home: the visitor's credits and where to buy more. */
export async function CreditsBar() {
  const supabase = await createClient()
  const user = await getAuthUser(supabase)
  const balance = user ? (await getWallet(supabase, user.id, 0, "credits")).balance : null
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2.5">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <HugeiconsIcon icon={Wallet01Icon} strokeWidth={2} aria-hidden className="size-5 text-primary" />
          {balance == null ? "Dropship prices are in credits. 1 credit = ₹1" : `Your credits: ${formatMoney(balance, true)}`}
        </p>
        {/* A full page load, not a Link: the payment window needs that page's own security headers (next.config.ts). */}
        <Button size="sm" nativeButton={false} render={<a href="/dropship/credits" />}>
          Buy credits
        </Button>
      </div>
    </div>
  )
}
