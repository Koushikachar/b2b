import { buildCatalogueUrl, parseCatalogueFilters, type CatalogueSearchParams } from "@/lib/catalogue"
import { CatalogueSection } from "@/components/storefront/catalogue-section"
import { RenderWhenNear } from "@/components/storefront/render-when-near"
import { CatalogueSkeleton } from "@/components/storefront/skeletons"

export async function AllProductsSection({
  searchParams,
  storeId,
}: {
  searchParams: CatalogueSearchParams
  storeId?: string | null
}) {
  // A filtered catalogue (/?category=…) is what the visitor came for: render it
  // now. The plain home page builds it only as they scroll near it.
  const filtered = buildCatalogueUrl("/", parseCatalogueFilters(searchParams)) !== "/"
  return (
    <section id="all-products" className="scroll-mt-20 border-y border-border bg-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-4 sm:py-5">
        <RenderWhenNear immediate={filtered} fallback={<CatalogueSkeleton />}>
          <CatalogueSection
            searchParams={searchParams}
            basePath="/"
            title="All products"
            description="Browse the full catalogue from verified suppliers, with live customer pricing and MOQs."
            storeId={storeId}
            showCategoryRail
          />
        </RenderWhenNear>
      </div>
    </section>
  )
}
