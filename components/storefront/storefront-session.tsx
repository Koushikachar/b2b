"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { isShopHome, shopForPath, withoutShop } from "@/shops/shared/slugs";
import {
  STOREFRONT_DEVICE_COOKIE,
  STOREFRONT_SESSION_COOKIE,
  STOREFRONT_SOURCE_COOKIE,
  classifyDevice,
  classifyTrafficSource,
} from "@/lib/storefront/session-cookie";

function readCookie(name: string): string | null {
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

/**
 * Ensures every storefront visitor (signed in or anonymous) carries a stable
 * `b2b_sid` cookie, so one browser stays one visitor. Server actions read it to attribute
 * append-only analytics events. Also counts each opened
 * shop home and product page. Renders nothing.
 */
export function StorefrontSession() {
  const pathname = usePathname();
  useEffect(() => {
    if (!readCookie(STOREFRONT_SESSION_COOKIE)) {
      const sessionId =
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      // One year: someone who comes back tomorrow is the same visitor.
      document.cookie = `${STOREFRONT_SESSION_COOKIE}=${encodeURIComponent(sessionId)}; path=/; max-age=31536000; SameSite=Lax`;
    }
    if (!readCookie(STOREFRONT_SOURCE_COOKIE)) {
      // Acquisition source, captured once per session from the referrer.
      const source = classifyTrafficSource(document.referrer);
      document.cookie = `${STOREFRONT_SOURCE_COOKIE}=${source}; path=/; SameSite=Lax`;
      // Coarse device bucket only — the raw user-agent never leaves the browser.
      const device = classifyDevice(navigator.userAgent);
      document.cookie = `${STOREFRONT_DEVICE_COOKIE}=${device}; path=/; SameSite=Lax`;
    }
  }, []);

  useEffect(() => {
    // From the browser, not from the page's render: a guest has no visitor id on the first
    // render, and a page is rendered again when it refreshes itself.
    const product = withoutShop(pathname).match(/^\/products\/([0-9a-f-]{36})$/)?.[1];
    if (product) navigator.sendBeacon?.(`/api/shop-view?product=${product}`);
    else if (isShopHome(pathname)) navigator.sendBeacon?.(`/api/shop-view?shop=${shopForPath(pathname ?? "")}`);
  }, [pathname]);

  return null;
}
