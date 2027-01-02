"use client"

import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from "react"
import dynamic from "next/dynamic"
import { usePathname, useRouter } from "next/navigation"
import { SearchShopContext } from "./storefront-data"
import { setRecentSearchShop } from "@/lib/recent-searches"
import { SHOPS, isShopHome, shopForPath, withoutShop } from "@/shops/shared/slugs"
import { DetailsPrompt } from "@/components/account/details-prompt"
import { PhoneRequiredPrompt } from "@/components/account/phone-required-prompt"
import { BusinessTypePrompt } from "@/components/storefront/business-type-prompt"
import { useLiveCartCount } from "@/lib/cart-count-event"
import { ScrollAnchorRestore } from "@/components/storefront/scroll-anchor-restore"
import { StorefrontHeader } from "@/components/layout/storefront-header"
import { StorefrontFooter } from "@/components/layout/storefront-footer"
import { StorefrontBottomNav } from "@/components/layout/storefront-bottom-nav"
import { MobileSearchBar } from "@/components/layout/mobile-search-bar"
import { WhatsAppButton } from "@/components/storefront/whatsapp-button"
import { SavePendingInterest } from "@/components/storefront/save-pending-interest"
import type { InterestChoice } from "@/components/storefront/interest-prompt"
import type { BuyerQuestion } from "@/lib/buyer/questions"
import { CoreClosingNotice } from "@/shops/core/closing-notice"
import { StoreTabs } from "@/shops/shared/store-tabs"
import { StorefrontSession } from "@/components/storefront/storefront-session"
import type { MegaMenuCategory } from "@/components/storefront/search-mega-menu"

// Signed-in only and renders nothing until a bonus is due, so load it (and the
// motion library it animates with) only for signed-in visitors.
const SignupBonus = dynamic(
  () => import("@/components/storefront/signup-bonus").then((mod) => mod.SignupBonus),
  { ssr: false },
)

// Signed-out visitors only; kept out of the signed-in bundle.
const GuestSignupPrompt = dynamic(
  () => import("@/components/storefront/guest-signup-prompt").then((mod) => mod.GuestSignupPrompt),
  { ssr: false },
)

// Only for visitors who have not answered yet.
const InterestPrompt = dynamic(
  () => import("@/components/storefront/interest-prompt").then((mod) => mod.InterestPrompt),
  { ssr: false },
)

// Signed-out visitors: what happens to the cart they fill.
const GuestCartPrompt = dynamic(
  () => import("@/components/storefront/guest-cart").then((mod) => mod.GuestCartPrompt),
  { ssr: false },
)

// Just logged in with a cart filled before.
const SaveGuestCart = dynamic(
  () => import("@/components/storefront/guest-cart").then((mod) => mod.SaveGuestCart),
  { ssr: false },
)

// Only for customers with a question left to answer.
const QuestionPrompt = dynamic(
  () => import("@/components/storefront/question-prompt").then((mod) => mod.QuestionPrompt),
  { ssr: false },
)

type User = { id: string; email: string; user_type: string; isStaff?: boolean; businessType?: string | null; phone?: string | null; fullName?: string | null; metaName?: string } | null
type NavCategory = { slug: string; name: string }

export function StorefrontShell({
  user,
  askPhone = false,
  categories,
  megaCategories,
  cartCount = 0,
  hasGuestCart = false,
  shopHome = "/core",
  selectOpen = true,
  packageOpen = false,
  dropshipOpen = false,
  packagePreview = false,
  interestOptions = [],
  question = null,
  children,
}: {
  user: User
  /** Buyer without a verified mobile number: ask before anything else. */
  askPhone?: boolean
  categories?: NavCategory[]
  megaCategories?: MegaMenuCategory[]
  cartCount?: number
  /** This browser holds products added before logging in. */
  hasGuestCart?: boolean
  /** Home of the shop being browsed (Core "/" or Select "/select"). */
  shopHome?: string
  /** Select is open to this person (everyone, or its preview accounts while in testing). */
  selectOpen?: boolean
  packageOpen?: boolean
  dropshipOpen?: boolean
  packagePreview?: boolean
  /** Answers to offer in the "what do you sell" question; empty once answered. */
  interestOptions?: InterestChoice[]
  /** One short question for a customer who has said what they sell. */
  question?: BuyerQuestion | null
  children: ReactNode
}) {
  // The header (cart count, logo, categories) comes from the shared layout,
  // which a tab tap does not re-render: ask the server again when the page's
  // shop differs from the header's, so Core and Select never mix.
  const router = useRouter()
  const pageShop = shopForPath(usePathname() ?? "/")
  const previewing = packagePreview && pageShop === "ecom-package"
  useEffect(() => {
    if (!previewing && pageShop && SHOPS[pageShop].home !== shopHome) router.refresh()
  }, [pageShop, shopHome, router, previewing])
  const searchShop = pageShop ?? shopForPath(shopHome) ?? "d2h-core"
  useLayoutEffect(() => setRecentSearchShop(SHOPS[searchShop].home), [searchShop])
  const pathname = usePathname()
  const liveCartCount = useLiveCartCount(cartCount)
  const inCart = pathname === "/cart" || pathname === "/checkout"
  // Product detail pages own a sticky buy bar, so the bottom nav (and its
  // reserved padding) is hidden there.
  const hideBottomNav = /^\/products\/[^/]+$/.test(withoutShop(pathname))
  // The one-time "what describes you" question waits for the signup popup.
  const [bonusSettled, setBonusSettled] = useState(false)
  const onBonusSettled = useCallback(() => setBonusSettled(true), [])
  // The bonus check can be slow or lost: required questions don't wait for it
  // longer than this.
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    const timer = setTimeout(() => setBonusSettled(true), 8000)
    return () => clearTimeout(timer)
  }, [userId])
  // One popup at a time: number, then name / email, then "what describes you".
  const asking = bonusSettled && !askPhone && user?.user_type === "buyer" && !user.isStaff
  const askDetails = asking && !user?.fullName
  const askBusinessType = asking && !askDetails && !user?.businessType
  const askInterest =
    interestOptions.length > 0 && !previewing && SHOPS[searchShop].home === shopHome &&
    !askPhone && !askDetails && !askBusinessType && (!user || bonusSettled)
  // Once asked in this shop, the question stays until it is closed: saving the
  // answer empties interestOptions while the thank-you is still open.
  const [asked, setAsked] = useState<string | null>(null)
  if (askInterest && asked !== searchShop) setAsked(searchShop)

  return (
    <div
      className={
        hideBottomNav
          ? "flex min-h-screen flex-col lg:pb-0"
          : "flex min-h-screen flex-col pb-(--bottom-nav-offset) lg:pb-0"
      }
    >
      <StorefrontSession />
      {user ? <SavePendingInterest /> : null}
      {user ? (hasGuestCart ? <SaveGuestCart /> : null) : <GuestCartPrompt />}
      <ScrollAnchorRestore />
      {user ? <SignupBonus accountKey={user.id} onSettled={onBonusSettled} /> : <GuestSignupPrompt />}
      {askPhone && bonusSettled ? <PhoneRequiredPrompt phone={user?.phone ?? null} /> : null}
      {askDetails ? <DetailsPrompt suggestedName={user?.metaName ?? ""} askEmail={!user?.email} /> : null}
      {askBusinessType ? <BusinessTypePrompt /> : null}
      {isShopHome(pathname) || /^\/(select|dropship|package)\//.test(withoutShop(pathname)) ? (
        <StoreTabs packageOpen={packageOpen} selectOpen={selectOpen} dropshipOpen={dropshipOpen} />
      ) : null}
      <SearchShopContext.Provider value={searchShop}>
        <StorefrontHeader
          key={searchShop}
          user={user}
          categories={categories}
          // The localhost preview has no Package cart or categories yet: never show Core's.
          megaCategories={previewing ? [] : megaCategories}
          cartCount={previewing ? 0 : liveCartCount}
          shopHome={previewing ? "/package" : shopHome}
        />
        <MobileSearchBar key={searchShop + "-mobile"} categories={previewing ? [] : (megaCategories ?? [])} shopHome={previewing ? "/package" : shopHome} />
        {/* Light brand tint on the side margins (all screen sizes), fading to the
            page background toward the centre so content stays clean. */}
        {/* pb-8: breathing room between the last product row and the footer. */}
        <main className="flex-1 bg-[linear-gradient(90deg,var(--brand-50),var(--background)_22%,var(--background)_78%,var(--brand-50))] pb-8">
          {pageShop === "d2h-core" || (inCart && searchShop === "d2h-core") ? <CoreClosingNotice inCart={inCart && liveCartCount > 0} /> : null}
          {children}
        </main>
        <StorefrontFooter user={user} />
      </SearchShopContext.Provider>
      <WhatsAppButton shop={searchShop} />
      {/* The options belong to the layout's shop: wait until the page is in that shop. */}
      {askInterest || asked === searchShop ? (
        <InterestPrompt key={searchShop} shop={searchShop} options={interestOptions} signedIn={Boolean(user)} />
      ) : null}
      {question && asking && !askDetails && !askBusinessType ? <QuestionPrompt key={question.key} question={question} /> : null}
      {!hideBottomNav && (
        <StorefrontBottomNav user={user} cartCount={liveCartCount} shopHome={shopHome} />
      )}
    </div>
  )
}
