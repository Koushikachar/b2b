import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { DASHBOARD_STORE_COOKIE, STORE_COOKIE_NAME } from "@/lib/store-context-types";
import { SHOP_COOKIE_OPTIONS, isShopSlug, shopForPath } from "@/shops/shared/slugs";

export async function proxy(request: NextRequest) {
  // Opening a shop's home (`/core` = Core, `/select` = Select) makes it the shop
  // the rest of the site follows. Set on the request too, so this same page
  // already reads it. No session refresh here: these are public pages.
  const { pathname, searchParams } = request.nextUrl;
  const requested = searchParams.get("shop");
  // "/products" is the old address of the list; it goes on to the shop's own.
  const search = pathname === "/products" || pathname.startsWith("/api/search/");
  const shop = search && isShopSlug(requested) ? requested : shopForPath(pathname);
  if (shop) {
    if (request.cookies.get(STORE_COOKIE_NAME)?.value === shop) return NextResponse.next();
    request.cookies.set(STORE_COOKIE_NAME, shop);
    const response = NextResponse.next({ request });
    // Suggestions and image lookups must not change the shop in another tab.
    if (pathname.startsWith("/api/search/")) return response;
    response.cookies.set(STORE_COOKIE_NAME, shop, SHOP_COOKIE_OPTIONS);
    return response;
  }
  if (search) return NextResponse.next();

  // A dashboard link says its shop: ?shop=select. The dashboard still checks that the account has that shop.
  const wanted = pathname.startsWith("/supplier/dashboard") ? shopForPath(`/${requested ?? ""}`) : null;
  if (!wanted || request.cookies.get(DASHBOARD_STORE_COOKIE)?.value === wanted) return await updateSession(request);
  request.cookies.set(DASHBOARD_STORE_COOKIE, wanted);
  const response = await updateSession(request);
  response.cookies.set(DASHBOARD_STORE_COOKIE, wanted, { ...SHOP_COOKIE_OPTIONS, path: "/supplier" });
  return response;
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
      source: "/stores/:shop(d2h-core|d2h-select|dropshopping)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    {
      source: "/:shop(select|dropship|package)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    {
      source: "/:shop(core|select|dropship|package)/:path*",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    {
      source: "/products",
      has: [{ type: "query", key: "shop", value: "d2h-core|d2h-select|dropshopping|ecom-package" }],
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    "/api/search/suggest",
    "/api/search/image",
    "/account/:path*",
    "/cart/:path*",
    "/checkout/:path*",
    "/orders/:path*",
    "/supplier/:path*",
    "/admin/:path*",
    "/auth/:path*",
  ],
};
