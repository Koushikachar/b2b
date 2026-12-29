"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import type { CatalogueFilters } from "@/lib/catalogue"
import { loadHomeCatalogue } from "@/lib/catalogue-actions"
import type { ShopSlug } from "@/shops/shared/slugs"
import type { CatalogueCategory, CataloguePage } from "@/lib/storefront"
import { Button } from "@/components/ui/button"
import { CatalogueSkeleton } from "@/components/storefront/skeletons"

// Its code loads only when it renders, never with the home page itself.
const Catalogue = dynamic(
  () => import("@/components/storefront/catalogue").then((mod) => mod.Catalogue),
  { loading: () => <CatalogueSkeleton /> },
)

type CatalogueData = { categoryData: CatalogueCategory[]; initialPage: CataloguePage }

// The unfiltered block, kept for the tab so Back from a product page renders
// at once (and the grid can restore its scroll) instead of fetching again.
const MAX_AGE_MS = 5 * 60_000
// One entry per shop, so Core and Select never show each other's list.
const cached = new Map<ShopSlug, { data: CatalogueData; at: number }>()

/**
 * The home page's "All products" block. Filtered (`initial` given): rendered
 * from the server's data. Unfiltered: fetched when the visitor scrolls within
 * 200px of it, so neither its data nor its code is part of the first load
 * (PageSpeed LCP: it was a third of the home payload).
 */
export function HomeCatalogue({
  filters,
  initial,
  basePath = "/core",
  shopSlug = "d2h-core",
  storeId,
}: {
  filters: CatalogueFilters
  initial?: CatalogueData
  basePath?: string
  shopSlug?: ShopSlug
  storeId?: string | null
}) {
  const [data, setData] = useState<CatalogueData | null>(() => {
    const hit = cached.get(shopSlug)
    return initial ?? (hit && Date.now() - hit.at < MAX_AGE_MS ? hit.data : null)
  })
  const [error, setError] = useState<string | null>(null)
  const [requested, setRequested] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setError(null)
    // Fetch the code alongside the data instead of after it.
    // A failed prefetch is retried by next/dynamic when the catalogue renders.
    import("@/components/storefront/catalogue").catch(() => {})
    try {
      const result = await loadHomeCatalogue(shopSlug)
      if (result.ok) {
        const loaded = { categoryData: result.categoryData, initialPage: result.initialPage }
        cached.set(shopSlug, { data: loaded, at: Date.now() })
        setData(loaded)
      } else {
        setError(result.message)
      }
    } catch {
      // The action itself failed (offline, or a stale tab after a deploy):
      // without this the skeleton would stay forever with no way to retry.
      setError("Could not load products. Check your connection and try again.")
    }
  }, [shopSlug])

  useEffect(() => {
    if (data || requested) return
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        setRequested(true)
        void load()
      },
      // Small on purpose: the block starts ~650px below the first screen, and a
      // bigger margin would fetch it during the page load.
      { rootMargin: "200px 0px" },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [data, requested, load])

  if (data) {
    const photo = Boolean(filters.imageToken)
    return (
      <Catalogue
        categoryData={data.categoryData}
        filters={filters}
        initialPage={data.initialPage}
        basePath={basePath}
        storeId={storeId}
        title={photo ? "Products similar to your photo" : "All products"}
        description={
          photo
            ? "Showing products visually similar to your uploaded image."
            : "Browse the full catalogue from suppliers, with live customer pricing and MOQs."
        }
        showCategoryRail={!photo}
      />
    )
  }

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center text-sm">
        <p className="text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    // The placeholder is about 400 elements: built only once the visitor is near.
    <div ref={ref} className="min-h-120">
      {requested ? <CatalogueSkeleton /> : null}
    </div>
  )
}
