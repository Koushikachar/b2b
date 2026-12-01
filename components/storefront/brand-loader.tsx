import type { ReactNode } from "react"
import { BrandLoaderArt, type BrandLoaderArtName } from "@/components/storefront/brand-loader-art"

/**
 * Branded loading screen for every shop page: an animated illustration
 * (globe or bird, SVG/SMIL; shown on client navigations, not the first page
 * load), a short label, and the page's own skeleton with an orange shimmer. It
 * fades in after a beat (globals.css `.brand-loading`), so a page that arrives
 * quickly never flashes it; the top progress bar covers that.
 */
export function BrandLoader({
  label,
  art = "globe",
  children,
}: {
  label: string
  art?: BrandLoaderArtName
  children: ReactNode
}) {
  return (
    <div className="brand-loading">
      <div className="flex flex-col items-center justify-center gap-1 pt-2 pb-5">
        <BrandLoaderArt art={art} />
        <span role="status" className="text-sm font-semibold text-foreground">
          {label}
          <span aria-hidden className="brand-loader-dots" />
        </span>
      </div>
      {children}
    </div>
  )
}
