"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { isShopHome } from "@/shops/shared/slugs"
import { scrollHomeToTop } from "@/lib/scroll-home-to-top"

/**
 * Brand logo mark, wrapped in a home link. public/logo.png is the
 * transparent mark (no white square), so it sits cleanly on any header colour.
 * Already on home: glides back up to the hero instead of a no-op navigation.
 */
export function Logo({ className, href: target }: { className?: string; href?: string }) {
  const pathname = usePathname()
  // On a shop's home the logo is that home; elsewhere "/" opens the first shop.
  const href = target ?? (isShopHome(pathname) ? pathname : "/")
  return (
    <Link
      href={href}
      onClick={(e) => scrollHomeToTop(e, pathname)}
      className="flex shrink-0 items-center"
      aria-label="Direct2Hub home"
    >
      <Image
        src="/logo.png"
        alt="Direct2Hub"
        width={40}
        height={40}
        // Chrome promotes on-screen images to high priority; keep this 4 KB
        // mark from competing with the page's LCP image.
        fetchPriority="low"
        className={className ?? "size-8"}
      />
    </Link>
  )
}
