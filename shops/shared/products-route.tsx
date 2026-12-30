import { Suspense } from "react"
import type { Metadata } from "next"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { CatalogueSection } from "@/components/storefront/catalogue-section"
import { CatalogueSkeleton } from "@/components/storefront/skeletons"
import { DEFAULT_OG_IMAGE } from "@/lib/seo"
import { getShopStoreBySlug } from "@/shops/shared/current-shop"
import { SHOPS, type ShopSlug } from "@/shops/shared/slugs"
import { PackageCategoryRow } from "@/shops/package/home"

/** What each shop's product list (app/(storefront)/<shop>/products) tells search engines. */
export function productsMetadata(shop: ShopSlug): Metadata {
  const { label, home } = SHOPS[shop]
  const title = `${label} Products Online in India`
  const description = `Browse Direct2Hub ${label} products with live prices for shops, resellers and online stores in India. Filter by category and price.`
  return {
    title,
    description,
    alternates: { canonical: `${home}/products` },
    openGraph: { title, description, url: `${home}/products`, images: [DEFAULT_OG_IMAGE] },
  }
}

export async function ProductsRoute({ searchParams, shop: slug }: { searchParams: Promise<CatalogueSearchParams>; shop: ShopSlug }) {
  const [sp, shop] = await Promise.all([searchParams, getShopStoreBySlug(slug)])
  const isPackage = shop.slug === "ecom-package"

  return (
    <div className="min-h-full bg-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-5">
        <Breadcrumbs
          items={[{ label: "Home", href: shop.homeHref }, { label: "Products" }]}
        />

        {isPackage ? <PackageCategoryRow /> : null}
        <Suspense fallback={<CatalogueSkeleton />}>
          <CatalogueSection
            searchParams={sp}
            basePath={`${shop.homeHref}/products`}
            title={isPackage ? "All packaging supplies" : "All products"}
            description={isPackage ? "Prices include GST." : "Live pricing and MOQs from suppliers."}
            headingLevel="h1"
            showCategoryRail={!isPackage}
            showCategories={!isPackage}
            storeId={shop.id}
          />
        </Suspense>
      </div>
    </div>
  )
}
