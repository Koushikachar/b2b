import { localPackagePreview } from "@/shops/package/local-preview"
import { createClient } from "@/lib/supabase/server"
import { getAuthUser, getSessionUser } from "@/lib/auth/session"
import { getCartCount } from "@/lib/buyer/cart-actions"
import { readGuestCart } from "@/lib/buyer/guest-cart"
import { canSeeShopSlug, getShopStore } from "@/shops/shared/current-shop"
import {
  getCachedMegaMenuCategories,
  getCachedNavigationCategories,
} from "@/lib/storefront-cache"
import { needsVerifiedPhone } from "@/lib/auth/phone-required"
import { isSmsEnabled } from "@/lib/auth/sms"
import { getInterestOptions, getOpenQuestion, hasAnsweredInterest } from "@/shops/shared/interests"
import { StorefrontShell } from "@/components/layout/storefront-shell"
import { StorefrontDataProvider } from "@/components/layout/storefront-data"

export default async function StorefrontLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient()
  const [authUser, shop, selectOpen, packageOpen, dropshipOpen, localPreview, guestCart] = await Promise.all([
    getAuthUser(supabase),
    getShopStore(),
    canSeeShopSlug("d2h-select"),
    canSeeShopSlug("ecom-package"),
    canSeeShopSlug("dropshopping"),
    localPackagePreview(),
    readGuestCart(),
  ])
  const [
    sessionUser,
    navCategories,
    megaCategories,
    cartCount,
    { interestOptions, question },
  ] = await Promise.all([
    getSessionUser(supabase),
    getCachedNavigationCategories(),
    // Package has no site categories of its own to list in the search panel.
    shop.slug === "ecom-package" ? [] : getCachedMegaMenuCategories(shop.id),
    authUser ? getCartCount(supabase, authUser.id, shop.id) : guestCart.filter((line) => line.shop === shop.slug).length,
    // "Which products do you sell most?": Core and Select, until this visitor (or customer, on any device) has answered in this shop.
    // After that: one short question at a time for signed-in customers.
    shop.slug === "ecom-package" || shop.slug === "dropshopping"
      ? { interestOptions: [], question: null }
      : hasAnsweredInterest(shop.slug, authUser?.id ?? null).then(async (answered) =>
          answered
            ? { interestOptions: [], question: authUser ? await getOpenQuestion(supabase, authUser.id) : null }
            : { interestOptions: await getInterestOptions(shop.slug), question: null },
        ),
  ])

  return (
    <StorefrontDataProvider categories={navCategories}>
      <StorefrontShell
        user={sessionUser}
        askPhone={needsVerifiedPhone(sessionUser, isSmsEnabled())}
        categories={navCategories}
        megaCategories={megaCategories}
        cartCount={cartCount}
        hasGuestCart={guestCart.length > 0}
        shopHome={shop.homeHref}
        interestOptions={interestOptions}
        question={question}
        selectOpen={selectOpen}
        packageOpen={packageOpen || localPreview}
        dropshipOpen={dropshipOpen}
        packagePreview={localPreview && !packageOpen}
      >
        {children}
      </StorefrontShell>
    </StorefrontDataProvider>
  )
}
