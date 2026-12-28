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
import {
  CatalogueSkeleton,
  HomeHeroSkeleton,
  SearchHeroSkeleton,
  PromotionalCollectionsSkeleton,
  RecommendedProductsSkeleton,
  TopCategoriesSkeleton,
} from "@/components/storefront/skeletons"

export const metadata: Metadata = {
  // absolute: the brand already leads, so skip the "| Direct2Hub" suffix.
  title: { absolute: "Direct2Hub Select – Curated Picks for Online Sellers" },
  description:
    "Shop winning and hot selling products for your online store on Direct2Hub Select. Deals under ₹9, ₹29, ₹49 and ₹99, with GST invoices and delivery across India.",
  alternates: { canonical: "/select" },
  openGraph: { title: "Direct2Hub Select", url: "/select", images: [DEFAULT_OG_IMAGE] },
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
      <h1 className="sr-only">Direct2Hub Select — curated picks for online sellers</h1>

      <Suspense fallback={<SearchHeroSkeleton />}>
        <SearchMegaMenuSection />
      </Suspense>

      <Suspense fallback={<HomeHeroSkeleton />}>
        <HomeHeroSection slot="select_hero" />
      </Suspense>

      <Suspense fallback={<PromotionalCollectionsSkeleton />}>
        <SelectPromotionalCollections />
      </Suspense>

      <Suspense fallback={<TopCategoriesSkeleton />}>
        <TopCategoriesSection />
      </Suspense>

      <Suspense fallback={null}>
        <RecentlyViewedSection />
      </Suspense>

      <Suspense fallback={null}>
        <FrequentlyBoughtSection />
      </Suspense>

      {/* Real customer delivery videos, the same as on Core; hidden until any are uploaded. */}
      <Suspense fallback={null}>
        <DeliveryVideosSection />
      </Suspense>

      <Suspense fallback={<RecommendedProductsSkeleton />}>
        <RecommendedProductsSection storeId={selectStoreId} />
      </Suspense>

      <Suspense
        fallback={
          <section className="border-y border-border bg-muted/60">
            <div className="mx-auto w-full max-w-[1440px] px-4 py-4 sm:py-5">
              <CatalogueSkeleton />
            </div>
          </section>
        }
      >
        <AllProductsSection searchParams={sp} storeId={selectStoreId} basePath="/select" shopSlug="d2h-select" />
      </Suspense>
    </div>
  )
}