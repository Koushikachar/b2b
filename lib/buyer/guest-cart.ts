import "server-only";

import { cookies } from "next/headers";
import { GUEST_CART_COOKIE, GUEST_CART_DAYS, decodeGuestCart, encodeGuestCart, type GuestLine } from "@/lib/guest-cart";

export async function readGuestCart(): Promise<GuestLine[]> {
  return decodeGuestCart((await cookies()).get(GUEST_CART_COOKIE)?.value);
}

/** Server actions only. Every change keeps the cart for another week. */
export async function writeGuestCart(lines: readonly GuestLine[]): Promise<void> {
  const jar = await cookies();
  if (lines.length === 0) {
    jar.delete(GUEST_CART_COOKIE);
    return;
  }
  jar.set(GUEST_CART_COOKIE, encodeGuestCart(lines), {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    maxAge: GUEST_CART_DAYS * 24 * 60 * 60,
  });
}
