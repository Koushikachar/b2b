import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { STORE_COOKIE_NAME } from "@/lib/store-context-types";
import { shopForPath } from "@/lib/shop-slugs";

export async function proxy(request: NextRequest) {
  // Opening a shop's home (`/core` = Core, `/select` = Select) makes it the shop
  // the rest of the site follows. Set on the request too, so this same page
  // already reads it. No session refresh here: these are public pages.
  const shop = shopForPath(request.nextUrl.pathname);
  if (shop) {
    if (request.cookies.get(STORE_COOKIE_NAME)?.value === shop) return NextResponse.next();
    request.cookies.set(STORE_COOKIE_NAME, shop);
    const response = NextResponse.next({ request });
    response.cookies.set(STORE_COOKIE_NAME, shop, {
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  }
  return await updateSession(request);
}

export const config = {
  matcher: [
    // Shop homes, but never a link prefetch: Next prefetches the store tabs in
    // the background, and that must not switch the visitor's shop.
    {
      source: "/core",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    {
      source: "/stores/:shop(d2h-core|d2h-select)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    {
      source: "/select",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    {
      source: "/select/:path*",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    "/account/:path*",
    "/cart/:path*",
    "/checkout/:path*",
    "/orders/:path*",
    "/supplier/:path*",
    "/admin/:path*",
    "/auth/:path*",
  ],
};
