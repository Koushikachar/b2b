import { isShopHome, withoutShop } from "@/shops/shared/slugs"
export const NAV_LINKS = [
  { label: "Categories", href: "/categories" },
  { label: "New Arrivals", href: "/products?sort=newest" },
  { label: "Store", href: "/stores" },
]

type NavUser = { user_type: string; isStaff?: boolean } | null

/**
 * Storefront nav links: the discovery links always, plus **Orders** for every
 * signed-in user. `/orders` is the buyer's order history; suppliers and admins
 * also shop, and their own order queues stay reachable from the account menu.
 * Signed-out visitors keep the discovery-only list — `/orders` redirects to
 * login.
 */
export function navLinksFor(user: NavUser, shopHome: string) {
  const links = NAV_LINKS.map((link) => (link.href.startsWith("/products") ? { ...link, href: shopHome + link.href } : link))
  return user ? [...links, { label: "Orders", href: "/orders" }] : links
}

export function dashboardHref(userType: string, isStaff = false): string {
  if (userType === "admin" && !isStaff) return "/admin/dashboard"
  if (userType === "supplier" || isStaff) return "/supplier/dashboard"
  return "/"
}

export type StorefrontTab =
  "home" | "categories" | "products" | "search" | "account" | "select" | "store"

/**
 * Shared active-state contract for the storefront's mobile navigation.
 * Search results win over All Products: `/products?q=…` is a search route, not
 * the plain catalog, while every other `/products` view remains All Products.
 */
export function isStorefrontTabActive(
  tab: StorefrontTab,
  pathname: string,
  hasSearchQuery = false
): boolean {
  pathname = withoutShop(pathname)
  switch (tab) {
    case "home":
      // D2H Select is a store's home page like D2H Core ("/core"), not the stores list.
      return isShopHome(pathname) || /^\/(select|dropship|package)\//.test(pathname)
    case "categories":
      return pathname === "/categories" || pathname.startsWith("/category/")
    case "products":
      return pathname === "/products" && !hasSearchQuery
    case "search":
      return pathname === "/products" && hasSearchQuery
    case "account":
      return pathname.startsWith("/auth") || pathname.startsWith("/account")
    case "select":
      return pathname === "/select" || pathname.startsWith("/select/")
    case "store":
      return (
        pathname === "/stores" ||
        pathname.startsWith("/stores/") ||
        pathname.startsWith("/store/") ||
        pathname.startsWith("/events/")
      )
  }
}
