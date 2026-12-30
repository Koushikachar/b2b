"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { StorefrontSearchOverlay } from "@/components/layout/storefront-search-overlay"
import { useHeroSearchVisible } from "@/components/layout/use-hero-search"
import type { MegaMenuCategory } from "@/components/storefront/search-mega-menu"
import { glassBarClass } from "@/components/storefront/glass"
import { Logo } from "@/components/layout/logo"
import { isShopHome, withoutShop } from "@/shops/shared/slugs"
import { cn } from "@/lib/utils"

/** Product-browsing pages that get the floating search icon on phones. */
const BROWSE_PAGES = /^\/(products|categories|category\/[^/]+|select(\/.*)?|dropship|package\/.*)$/

/**
 * Phone search (desktop has it in the sticky header), Blinkit-style glass:
 * - homepage: a full search bar that slides in once the hero search has
 *   scrolled away (never two search boxes at once);
 * - search results (`?q=`): the full bar with the searched words, in the page
 *   flow so it never covers the results heading;
 * - product-browsing pages (BROWSE_PAGES): a floating glass search button,
 *   top right;
 * - everything else, including product pages (their own top row has search):
 *   nothing.
 */
export function MobileSearchBar({ categories, shopHome }: { categories: MegaMenuCategory[]; shopHome: string }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const heroSearch = useHeroSearchVisible()
  const key = `${pathname}?${searchParams.toString()}`

  const query = searchParams.get("q")?.trim() ?? ""
  // Package lists its search results on its own home path.
  const isHome = isShopHome(pathname) && !(pathname === "/package" && query)

  if (!isHome && query) {
    return (
      <header
        className={cn("sticky top-0 z-40 px-4 pt-[calc(var(--safe-area-top)+0.5rem)] pb-2 lg:hidden", glassBarClass)}
      >
        <div className="flex items-center gap-2.5">
          <Logo className="size-10 shrink-0 rounded-md object-contain" href={shopHome} />
          <div className="relative min-w-0 flex-1">
            <StorefrontSearchOverlay key={key} categories={categories} variant="field" query={query} />
          </div>
        </div>
      </header>
    )
  }

  if (!isHome) {
    // Only where people browse products; Store, Account, More, Orders, Cart
    // and Checkout don't need it. Product pages have their own top-row icon.
    if (!BROWSE_PAGES.test(withoutShop(pathname))) return null
    return (
      // <header>: the search panel opens directly below the element it lives in.
      <header className="pointer-events-none fixed top-[calc(var(--safe-area-top)+0.5rem)] right-3 z-40 lg:hidden">
        <div className="pointer-events-auto">
          <StorefrontSearchOverlay key={key} categories={categories} variant="glass" />
        </div>
      </header>
    )
  }

  const visible = heroSearch === false
  return (
    <header
      aria-hidden={!visible}
      inert={!visible}
      className={cn(
        "fixed inset-x-0 top-0 z-40 px-4 pt-[calc(var(--safe-area-top)+0.5rem)] pb-2 shadow-xs transition-transform duration-200 ease-(--motion-settle) lg:hidden",
        glassBarClass,
        !visible && "-translate-y-full",
      )}
    >
      {/* Logo on the left: tapping it glides back up to the hero. */}
      <div className="flex items-center gap-2.5">
        <Logo className="size-10 shrink-0 rounded-md object-contain" href={shopHome} />
        <div className="min-w-0 flex-1">
          <StorefrontSearchOverlay key={key} categories={categories} variant="field" />
        </div>
      </div>
    </header>
  )
}
