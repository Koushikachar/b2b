import type { ReactNode } from "react"
import Image from "next/image"

const ART = {
  globe: "/loading-globe.svg",
  bird: "/loading-bird.svg",
} as const

/**
 * Branded loading screen for catalogue routes (categories, a category,
 * Under ₹X, collections): an animated illustration (SVG/SMIL, so it plays
 * without JavaScript), a short label, and the page's own skeleton with an
 * orange shimmer. It fades in after a beat (globals.css `.brand-loading`), so a
 * page that arrives quickly never flashes it; the top progress bar covers that.
 */
export function BrandLoader({
  label,
  art = "globe",
  children,
}: {
  label: string
  art?: keyof typeof ART
  children: ReactNode
}) {
  return (
    <div className="brand-loading">
      <div className="flex flex-col items-center justify-center gap-1 pt-2 pb-5">
        <Image src={ART[art]} alt="" width={96} height={96} unoptimized priority className="size-24" />
        <span role="status" className="text-sm font-semibold text-foreground">
          {label}
          <span aria-hidden className="brand-loader-dots" />
        </span>
      </div>
      {children}
    </div>
  )
}
