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
import { BuyingGuide, GuideLink } from "@/shops/shared/buying-guide"
import { DEFAULT_OG_IMAGE, SELECT_MIN_ORDER } from "@/lib/seo"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { AllProductsSection } from "@/components/storefront/home-sections"
import { SearchMegaMenuSection } from "@/components/storefront/search-mega-menu-section"
import {
  CatalogueSkeleton,
  SearchHeroSkeleton,
  PromotionalCollectionsSkeleton,
  RecommendedProductsSkeleton,
  TopCategoriesSkeleton,
} from "@/components/storefront/skeletons"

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

      <Suspense fallback={<SearchHeroSkeleton />}>
        <SearchMegaMenuSection />
      </Suspense>

      <Suspense fallback={null}>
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

      {/* Above the product list: that one keeps loading, so nothing under it is ever seen. */}
      <BuyingGuide
        title="Wholesale products for online sellers in India"
        blocks={[
          {
            heading: "Products that sell",
            body: (
              <>
                Start with <GuideLink href="/select/winning">winning products</GuideLink>, picked by sellers because they
                sell well, or <GuideLink href="/select/hot-selling">hot selling products</GuideLink> that are moving fast now.
              </>
            ),
          },
          {
            heading: "Wholesale prices you can see",
            body: (
              <>
                Every product shows its price per piece and its minimum quantity. Browse all{" "}
                <GuideLink href="/select/under/99">products under ₹99</GuideLink> or shop{" "}
                <GuideLink href="/categories">by category</GuideLink>.
              </>
            ),
          },
          {
            heading: "Easy to order",
            body: `Mix products until your cart reaches ${SELECT_MIN_ORDER}, the minimum for a Select order. GST is added at checkout, every order comes with a GST invoice, and we deliver across India.`,
          },
        ]}
      />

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