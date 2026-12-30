/**
 * The shops customers can browse. Each has its own catalogue, cart and orders;
 * everything that differs by name or address is in this one table.
 */
export const SHOPS = {
  "d2h-core": { label: "Core", home: "/core", orderPrefix: "DCORE" },
  "d2h-select": { label: "Select", home: "/select", orderPrefix: "DSELECT" },
  // Starts with every Select product; own prices and edits, paid with its own credits.
  dropshopping: { label: "Dropship", home: "/dropship", orderPrefix: "DDROPSHIP" },
  "ecom-package": { label: "Package", home: "/package", orderPrefix: "DPACKAGE" },
} as const;

export type ShopSlug = keyof typeof SHOPS;

/** The shop that sells for credits (1 credit = ₹1) instead of rupees. */
export const CREDIT_SHOP = "dropshopping" satisfies ShopSlug;

/** Shops that sell Select's stock: same partner, warehouse and stock counts. */
export function sellsSelectStock(slug: string | null | undefined): boolean {
  return slug === "d2h-select" || slug === CREDIT_SHOP;
}
export type ShopHome = (typeof SHOPS)[ShopSlug]["home"];
export const SHOP_SLUGS = Object.keys(SHOPS) as ShopSlug[];

export function isShopSlug(value: unknown): value is ShopSlug {
  return typeof value === "string" && Object.hasOwn(SHOPS, value);
}

/** A shop's own home page. `/` itself opens Select (next.config.ts). */
export function isShopHome(pathname: string | null | undefined): boolean {
  return SHOP_SLUGS.some((slug) => SHOPS[slug].home === pathname);
}

/** The shop a path belongs to: its home, the pages under it and its store profile. */
export function shopForPath(pathname: string): ShopSlug | null {
  return SHOP_SLUGS.find((slug) => {
    const { home } = SHOPS[slug];
    return pathname === home || pathname.startsWith(`${home}/`) || pathname === `/stores/${slug}`;
  }) ?? null;
}

/** A product's address in its shop: /select/products/… */
export function productPath(shop: string | null | undefined, id: string): string {
  return `${SHOPS[isShopSlug(shop) ? shop : "d2h-core"].home}/products/${id}`;
}

/** The address without its shop when it is a product page or list: /select/products/1 is /products/1. */
export function withoutShop(pathname: string | null | undefined): string {
  const path = pathname ?? "/";
  const shop = shopForPath(path);
  const rest = shop ? path.slice(SHOPS[shop].home.length) : "";
  return /^\/products(\/|$)/.test(rest) ? rest : path;
}

/** The shop an order number belongs to; numbers from before the shops (D2H-...) are Core. */
export function shopForOrder(reference: string): ShopSlug {
  return SHOP_SLUGS.find((slug) => reference.startsWith(`${SHOPS[slug].orderPrefix}-`)) ?? "d2h-core";
}

/** Options of the cookie that remembers the shop (its name: lib/store-context-types.ts). */
export const SHOP_COOKIE_OPTIONS = {
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  httpOnly: true,
  maxAge: 60 * 60 * 24 * 30,
} as const;
