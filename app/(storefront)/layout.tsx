import { createClient } from "@/lib/supabase/server"
import { getAuthUser, getSessionUser } from "@/lib/auth/session"
import { getCartCount } from "@/lib/buyer/cart-actions"
import {
  getCachedMegaMenuCategories,
  getCachedNavigationCategories,
} from "@/lib/storefront-cache"
import { needsVerifiedPhone } from "@/lib/auth/phone-required"
import { isSmsEnabled } from "@/lib/auth/sms"
import { StorefrontShell } from "@/components/layout/storefront-shell"
import { StorefrontDataProvider } from "@/components/layout/storefront-data"

export default async function StorefrontLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient()
  const authUser = await getAuthUser(supabase)
  const [
    sessionUser,
    navCategories,
    megaCategories,
    cartCount,
  ] = await Promise.all([
    getSessionUser(supabase),
    getCachedNavigationCategories(),
    getCachedMegaMenuCategories(),
    authUser ? getCartCount(supabase, authUser.id) : Promise.resolve(0),
  ])

  return (
    <StorefrontDataProvider categories={navCategories}>
      <StorefrontShell
        user={sessionUser}
        askPhone={needsVerifiedPhone(sessionUser, isSmsEnabled())}
        categories={navCategories}
        megaCategories={megaCategories}
        cartCount={cartCount}
      >
        {children}
      </StorefrontShell>
    </StorefrontDataProvider>
  )
}
