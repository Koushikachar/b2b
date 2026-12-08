/** Cookie used to persist a customer's store selection across the storefront. */
export const STORE_COOKIE_NAME = "d2b_store";

export type ActiveStore = {
  id: string;
  name: string;
  slug: string;
  status: string;
};

/**
 * Stores whose supplier dashboard is open. Every other store (Ecom Package,
 * Dropship) shows "(soon)" in the store switcher and opens the coming-soon
 * page. The storefront tabs keep their own "Soon" list (store-tabs.tsx).
 */
export const DASHBOARD_READY_STORES = ["d2h-core", "d2h-select"] as const;

export function isDashboardReady(slug: string): boolean {
  return (DASHBOARD_READY_STORES as readonly string[]).includes(slug);
}

/**
 * Stores with the whole dashboard (orders, analytics, customers, discounts,
 * home-page arrangement): the two open shops. Orders, totals and analytics
 * show the active store only.
 */
export function hasFullDashboard(slug: string): boolean {
  return slug === "d2h-core" || slug === "d2h-select";
}
