import { Suspense } from "react"
import type { Metadata } from "next"
import { getCachedDealsStoreId } from "@/lib/storefront-cache"
import { SelectPromotionalCollections } from "@/shops/select/collections"
import { HomeHeroSection } from "@/components/storefront/home-hero"
import { TopCategoriesSection } from "@/components/storefront/home-categories"
import { FrequentlyBoughtSection } from "@/components/storefront/frequently-bought"
import { DeliveryVideosSection } from "@/components/storefront/delivery-videos"
import { RecentlyViewedSection } from "@/components/storefront/home-recently-viewed"
import { RecommendedProductsSection } from "@/components/storefront/home-recommended"
import { DEFAULT_OG_IMAGE } from "@/lib/seo"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { AllProductsSection } from "@/components/storefront/home-sections"
import { SearchMegaMenuSection } from "@/components/storefront/search-mega-menu-section"

export const metadata: Metadata = {
  // absolute: the brand already leads, so skip the "| Direct2Hub" suffix.
  title: { absolute: "Wholesale Products for Online Sellers | Direct2Hub Select" },
  description:
    "Buy winning and hot selling products at wholesale prices on Direct2Hub Select. Made for resellers and online stores in India, with GST invoices.",
  alternates: { canonical: "/select" },
  openGraph: { title: "Wholesale products for online sellers – Direct2Hub Select", url: "/select", images: [DEFAULT_OG_IMAGE] },
}

export default async function SelectPage({
  searchParams,
}: {
  searchParams: Promise<CatalogueSearchParams>
}) {
  const sp = await searchParams
  // Everything on this page is D2H Select's own catalogue (never D2H Core).
  const selectStoreId = await getCachedDealsStoreId()

  return (
    <div className="min-h-full bg-white">
      <h1 className="sr-only">Direct2Hub Select — wholesale products for online sellers in India</h1>

      {/* The top of the page has no Suspense: its data is cached, and swapping
          placeholders for it kept slow phones on a grey page for seconds. */}
      <SearchMegaMenuSection />

      <HomeHeroSection slot="select_hero" />

      <SelectPromotionalCollections />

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
          <RecommendedProductsSection storeId={selectStoreId} />
        </Suspense>
      </div>

      <AllProductsSection searchParams={sp} storeId={selectStoreId} basePath="/select" shopSlug="d2h-select" />
    </div>
  )
}