/** The two shops customers can browse, each with its own catalogue, cart and orders. */
export const SHOP_SLUGS = ["d2h-core", "d2h-select"] as const;
export type ShopSlug = (typeof SHOP_SLUGS)[number];

export function isShopSlug(value: unknown): value is ShopSlug {
  return typeof value === "string" && (SHOP_SLUGS as readonly string[]).includes(value);
}

/** The shop a path belongs to, when the path is a shop's own home. */
export function shopForPath(pathname: string): ShopSlug | null {
  if (pathname === "/core" || pathname === "/stores/d2h-core") return "d2h-core";
  if (pathname === "/stores/d2h-select" || pathname === "/select" || pathname.startsWith("/select/")) return "d2h-select";
  return null;
}
