import type { MouseEvent } from "react"
import { isShopHome } from "@/shops/shared/slugs"

/**
 * A home link tapped while already on home: scroll to the hero instead of a
 * same-URL navigation (which keeps the scroll position). Elsewhere: normal link.
 */
export function scrollHomeToTop(event: MouseEvent<HTMLAnchorElement>, pathname: string): void {
  if (!isShopHome(pathname) || event.currentTarget.pathname !== pathname || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
  event.preventDefault()
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" })
}
