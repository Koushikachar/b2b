"use client"

import { useCallback, useState, type ReactNode } from "react"
import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { BusinessTypePrompt } from "@/components/storefront/business-type-prompt"
import { useLiveCartCount } from "@/lib/cart-count-event"
import { ScrollAnchorRestore } from "@/components/storefront/scroll-anchor-restore"
import { StorefrontHeader } from "@/components/layout/storefront-header"
import { StorefrontFooter } from "@/components/layout/storefront-footer"
import { StorefrontBottomNav } from "@/components/layout/storefront-bottom-nav"
import { MobileSearchBar } from "@/components/layout/mobile-search-bar"
import { StoreTabs } from "@/components/storefront/store-tabs"
import { StorefrontSession } from "@/components/storefront/storefront-session"
import type { MegaMenuCategory } from "@/components/storefront/search-mega-menu"

// Signed-in only and renders nothing until a bonus is due, so load it (and the
// motion library it animates with) only for signed-in visitors.
const SignupBonus = dynamic(
  () => import("@/components/storefront/signup-bonus").then((mod) => mod.SignupBonus),
  { ssr: false },
)


type User = { id: string; email: string; user_type: string; isStaff?: boolean; businessType?: string | null } | null
type NavCategory = { slug: string; name: string }

export function StorefrontShell({
  user,
  categories,
  megaCategories,
  cartCount = 0,
  children,
}: {
  user: User
  categories?: NavCategory[]
  megaCategories?: MegaMenuCategory[]
  cartCount?: number
  children: ReactNode
}) {
  const pathname = usePathname()
  const liveCartCount = useLiveCartCount(cartCount)
  // Product detail pages own a sticky buy bar, so the bottom nav (and its
  // reserved padding) is hidden there.
  const hideBottomNav = /^\/products\/[^/]+$/.test(pathname ?? "")
  // The one-time "what describes you" question waits for the signup popup.
  const [bonusSettled, setBonusSettled] = useState(false)
  const onBonusSettled = useCallback(() => setBonusSettled(true), [])
  const askBusinessType =
    bonusSettled && user?.user_type === "buyer" && !user.isStaff && !user.businessType

  return (
    <div
      className={
        hideBottomNav
          ? "flex min-h-screen flex-col lg:pb-0"
          : "flex min-h-screen flex-col pb-(--bottom-nav-offset) lg:pb-0"
      }
    >
      <StorefrontSession />
      <ScrollAnchorRestore />
      {user ? <SignupBonus accountKey={user.id} onSettled={onBonusSettled} /> : null}
      {askBusinessType ? <BusinessTypePrompt /> : null}
      {pathname === "/" || pathname === "/select" || pathname?.startsWith("/select/") ? (
        <StoreTabs />
      ) : null}
      <StorefrontHeader
        user={user}
        categories={categories}
        megaCategories={megaCategories}
        cartCount={liveCartCount}
      />
      <MobileSearchBar categories={megaCategories ?? []} />
      {/* Light brand tint on the side margins (all screen sizes), fading to the
          page background toward the centre so content stays clean. */}
      {/* pb-8: breathing room between the last product row and the footer. */}
      <main className="flex-1 bg-[linear-gradient(90deg,var(--brand-50),var(--background)_22%,var(--background)_78%,var(--brand-50))] pb-8">
        {children}
      </main>
      <StorefrontFooter user={user} />
      {!hideBottomNav && (
        <StorefrontBottomNav user={user} cartCount={liveCartCount} />
      )}
    </div>
  )
}
