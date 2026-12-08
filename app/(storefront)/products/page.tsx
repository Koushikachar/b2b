import { Suspense } from "react"
import type { Metadata } from "next"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { CatalogueSection } from "@/components/storefront/catalogue-section"
import { CatalogueSkeleton } from "@/components/storefront/skeletons"
import { DEFAULT_OG_IMAGE } from "@/lib/seo"
import { getShopStore } from "@/lib/shop-store"

export const metadata: Metadata = {
  title: "Browse Wholesale Products",
  description:
    "Browse wholesale products with live pricing and MOQs from verified Indian suppliers. Filter by category, price, MOQ and availability.",
  alternates: { canonical: "/products" },
  openGraph: {
    title: "Browse Wholesale Products",
    description:
      "Browse wholesale products with live pricing and MOQs from verified Indian suppliers. Filter by category, price, MOQ and availability.",
    url: "/products",
    images: [DEFAULT_OG_IMAGE],
  },
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<CatalogueSearchParams>
}) {
  const [sp, shop] = await Promise.all([searchParams, getShopStore()])

  return (
    <div className="min-h-full bg-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-5">
        <Breadcrumbs
          items={[{ label: "Home", href: shop.homeHref }, { label: "Products" }]}
        />

        <Suspense fallback={<CatalogueSkeleton />}>
          <CatalogueSection
            searchParams={sp}
            basePath="/products"
            title="All products"
            description="Live wholesale pricing and MOQs from verified suppliers."
            headingLevel="h1"
            showCategoryRail
            storeId={shop.id}
          />
        </Suspense>
      </div>
    </div>
  )
}
