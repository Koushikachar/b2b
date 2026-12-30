/** Cookie used to persist a customer's store selection across the storefront. */
export const STORE_COOKIE_NAME = "d2b_store";
/** Cookie with the store the supplier dashboard works on. */
export const DASHBOARD_STORE_COOKIE = "d2b_dashboard_store";

export type ActiveStore = {
  id: string;
  name: string;
  slug: string;
  status: string;
};

/**
 * Stores whose supplier dashboard is open. Any other store shows "(soon)" in the store switcher and opens the coming-soon
 * page. The storefront tabs keep their own "Soon" list (store-tabs.tsx).
 */
export const DASHBOARD_READY_STORES = ["d2h-core", "d2h-select", "dropshopping", "ecom-package"] as const;

export function isDashboardReady(slug: string): boolean {
  return (DASHBOARD_READY_STORES as readonly string[]).includes(slug);
}

/**
 * Stores with the whole dashboard (orders, analytics, customers, discounts,
 * home-page arrangement): Core, Select, Dropship and Package. Orders, totals and analytics
 * show the active store only.
 */
export function hasFullDashboard(slug: string): boolean {
  return isDashboardReady(slug);
}
