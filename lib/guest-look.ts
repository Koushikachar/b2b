import { shopForPath, withoutShop } from "@/shops/shared/slugs";

// A signed-out visitor may look at a few products, then signs in to go on (owner, 2026-12-30).
// Counted in the visitor's own browser. Search engines keep nothing between pages, so they still
// read every page; pages with information (help, privacy, terms) and signing in always stay open.

export const FREE_PRODUCTS = 3;
const KEY = "d2h:guest-products";
const SHOP_PAGES = /^\/(products|category|categories|collections|under|stores?|events)(\/|$)/;

/** The products looked at after opening `pathname`: one more only for a product not seen before. */
export function productsAfter(seen: string[], pathname: string): string[] {
  const id = withoutShop(pathname).match(/^\/products\/([^/]+)$/)?.[1];
  // One past the free ones is enough to know.
  return !id || seen.includes(id) || seen.length > FREE_PRODUCTS ? seen : [...seen, id];
}

/** Has this visitor used up the free look, and is this a page of a shop? */
export function mustSignIn(seen: string[], pathname: string): boolean {
  return seen.length > FREE_PRODUCTS && (shopForPath(pathname) !== null || SHOP_PAGES.test(pathname));
}

/** Browser only: counts the opened page and says whether to ask for sign-in now. */
export function guestLookIsOver(pathname: string): boolean {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    const before = Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
    const seen = productsAfter(before, pathname);
    if (seen !== before) localStorage.setItem(KEY, JSON.stringify(seen));
    return mustSignIn(seen, pathname);
  } catch {
    // Storage blocked: never lock someone out over it.
    return false;
  }
}
