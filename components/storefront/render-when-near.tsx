"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

// Set once this has mounted in the tab: later client navigations (e.g. Back
// from a product page) render at once, so the grid can restore its scroll.
let mountedBefore = false

/**
 * On a fresh page load, shows `fallback` and swaps in `children` once the
 * placeholder comes within 200px of the viewport. The children's data
 * already arrived with the page; this only defers building and hydrating their
 * DOM (PageSpeed: the home catalogue was a third of the blocking time).
 */
export function RenderWhenNear({
  children,
  fallback,
  immediate = false,
}: {
  children: ReactNode
  fallback: ReactNode
  /** Render straight away (e.g. a filtered catalogue the visitor asked for). */
  immediate?: boolean
}) {
  const [near, setNear] = useState(immediate || mountedBefore)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    mountedBefore = true
    if (near || immediate) return
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true)
      },
      // Small on purpose: the home catalogue starts ~650px below the first
      // screen, and a bigger margin would build it during the page load.
      { rootMargin: "200px 0px" },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [near, immediate])

  if (near || immediate) return <>{children}</>
  return <div ref={ref}>{fallback}</div>
}
