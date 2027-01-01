import { LOGIN_PATH } from "@/lib/auth/paths";
import { SHOP_SLUGS, isShopSlug, type ShopSlug } from "@/shops/shared/slugs";

// The cart of someone who has not logged in. It lives in a cookie of their own browser for a
// day and moves to their account when they log in (mergeGuestCart). Nothing is stored about them.

export type GuestLine = { productId: string; variantId: string | null; quantity: number; shop: ShopSlug };

export const GUEST_CART_COOKIE = "d2h_guest_cart";
export const GUEST_CART_HOURS = 24;
/** After logging in they see their cart, with everything they added. */
export const GUEST_CART_LOGIN = `${LOGIN_PATH}?next=/cart`;
/** Keeps the cookie well under the 4 KB a browser accepts. */
export const GUEST_CART_MAX_LINES = 30;
const MAX_QUANTITY = 100_000;

const pack = (id: string) => id.replaceAll("-", "");
const unpack = (hex: string) => (/^[0-9a-f]{32}$/.test(hex) ? hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : null);

/** One line per "~": product.variant.quantity.shop. Only characters a cookie keeps as they are. */
export function encodeGuestCart(lines: readonly GuestLine[]): string {
  return lines
    .map((line) => [pack(line.productId), line.variantId ? pack(line.variantId) : "", line.quantity, SHOP_SLUGS.indexOf(line.shop) < 0 ? "" : line.shop].join("."))
    .join("~");
}

/** What the browser sent is never trusted: lines that are not whole are dropped. */
export function decodeGuestCart(value: string | undefined): GuestLine[] {
  const lines: GuestLine[] = [];
  for (const part of (value ?? "").split("~").slice(0, GUEST_CART_MAX_LINES)) {
    const [product = "", variant = "", amount = "", shop = ""] = part.split(".");
    const productId = unpack(product);
    const variantId = variant ? unpack(variant) : null;
    const quantity = Number(amount);
    if (!productId || (variant && !variantId) || !isShopSlug(shop)) continue;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) continue;
    lines.push({ productId, variantId, quantity, shop });
  }
  return lines;
}

/** A guest line's id, where a saved cart uses the id of its row. */
export const guestLineId = (line: GuestLine) => line.variantId ?? line.productId;

/** Sets a line's quantity: adds it when new, removes it at 0. */
export function withGuestLine(lines: readonly GuestLine[], next: GuestLine): GuestLine[] {
  const id = guestLineId(next);
  if (next.quantity < 1) return lines.filter((line) => guestLineId(line) !== id);
  return lines.some((line) => guestLineId(line) === id)
    ? lines.map((line) => (guestLineId(line) === id ? next : line))
    : [...lines, next];
}
