import { Suspense } from "react"
import { getCachedDealsStoreId } from "@/lib/storefront-cache"
import { SelectPromotionalCollections } from "@/shops/select/collections"
import { HomeHeroSection } from "@/components/storefront/home-hero"
import { TopCategoriesSection } from "@/components/storefront/home-categories"
import { FrequentlyBoughtSection } from "@/components/storefront/frequently-bought"
import { DeliveryVideosSection } from "@/components/storefront/delivery-videos"
import { RecentlyViewedSection } from "@/components/storefront/home-recently-viewed"
import { RecommendedProductsSection } from "@/components/storefront/home-recommended"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { AllProductsSection } from "@/components/storefront/home-sections"
import { SearchMegaMenuSection } from "@/components/storefront/search-mega-menu-section"
import { SHOPS } from "@/shops/shared/slugs"

/** The home page of Select, and of Dropship, which sells the same products. */
export async function SelectHome({ searchParams: sp, shop, top }: {
  searchParams: CatalogueSearchParams
  shop: "d2h-select" | "dropshopping"
  /** Shown above the banner. */
  top?: React.ReactNode
}) {
  const { home, label } = SHOPS[shop]
  // Everything on this page is this shop's own catalogue (never D2H Core).
  const storeId = await getCachedDealsStoreId(shop)

  return (
    <div className="min-h-full bg-white">
      <h1 className="sr-only">Direct2Hub {label} — wholesale products for online sellers in India</h1>

      {/* The top of the page has no Suspense: its data is cached, and swapping
          placeholders for it kept slow phones on a grey page for seconds. */}
      <SearchMegaMenuSection />

      {top}

      <HomeHeroSection slot="select_hero" />

      <SelectPromotionalCollections shop={shop} />

      <TopCategoriesSection />

      <Suspense fallback={null}>
        <RecentlyViewedSection />
      </Suspense>

      <Suspense fallback={null}>
        <FrequentlyBoughtSection />
      </Suspense>

      {/* Real customer delivery videos, the same as on Core; hidden until any are uploaded. */}
      <div className="below-fold">
        {/* Suspense: this row starts up on its own, not in one long step with the page. */}
        <Suspense fallback={null}>
          <DeliveryVideosSection />
        </Suspense>
      </div>

      <div className="below-fold">
        <Suspense fallback={null}>
          <RecommendedProductsSection storeId={storeId} />
        </Suspense>
      </div>

      <AllProductsSection searchParams={sp} storeId={storeId} basePath={home} shopSlug={shop} />
    </div>
  )
}
