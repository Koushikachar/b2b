import {
  buildCatalogueUrl,
  catalogueFiltersKey,
  parseCatalogueFilters,
  type CatalogueSearchParams,
} from "@/lib/catalogue"
import { getCachedCatalogueCategories, getCachedCataloguePage } from "@/lib/storefront-cache"
import { HomeCatalogue } from "@/components/storefront/home-catalogue"
import type { ShopSlug } from "@/shops/shared/slugs"

export async function AllProductsSection({
  searchParams,
  storeId,
  basePath = "/core",
  shopSlug = "d2h-core",
}: {
  searchParams: CatalogueSearchParams
  storeId?: string | null
  /** The shop's home: filters stay on it. */
  basePath?: string
  shopSlug?: ShopSlug
}) {
  const filters = parseCatalogueFilters(searchParams)
  // A filtered catalogue (/?category=…) is what the visitor came for: its data
  // comes with the page and it renders on the server. The plain home page
  // fetches it as they scroll near it. Either way the catalogue's code is
  // loaded by HomeCatalogue, never with the home page itself (PageSpeed).
  const filtered = buildCatalogueUrl(basePath, filters) !== basePath
  const initial = filtered
    ? await Promise.all([getCachedCatalogueCategories(storeId), getCachedCataloguePage(filters, storeId)]).then(
        ([categoryData, initialPage]) => ({ categoryData, initialPage }),
      )
    : undefined
  return (
    <section id="all-products" className="scroll-mt-20 border-y border-border bg-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-4 sm:py-5">
        <HomeCatalogue
          key={catalogueFiltersKey(filters)}
          filters={filters}
          initial={initial}
          basePath={basePath}
          shopSlug={shopSlug}
          storeId={storeId}
        />
      </div>
    </section>
  )
}
