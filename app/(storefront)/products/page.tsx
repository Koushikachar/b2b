import { Suspense } from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { CatalogueSection } from "@/components/storefront/catalogue-section"
import { CatalogueSkeleton } from "@/components/storefront/skeletons"
import { DEFAULT_OG_IMAGE } from "@/lib/seo"
import { getShopStore } from "@/shops/shared/current-shop"
import { PackageCategoryRow } from "@/shops/package/home"
import { localPackagePreview, previewingPackage } from "@/shops/package/local-preview"

export const metadata: Metadata = {
  title: "Wholesale Products Online in India",
  description:
    "Browse wholesale products with live prices and low minimum quantities for shops, resellers and online stores in India. Filter by category and price.",
  alternates: { canonical: "/products" },
  openGraph: {
    title: "Wholesale Products Online in India",
    description:
      "Browse wholesale products with live prices and low minimum quantities for shops, resellers and online stores in India. Filter by category and price.",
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
  // Localhost preview of the closed Package shop: search its products, not Core's.
  if (sp.shop === "ecom-package" && shop.slug !== "ecom-package" && (await localPackagePreview())) {
    redirect(`/package?q=${encodeURIComponent(String(sp.q ?? ""))}`)
  }
  if (!sp.q && (await previewingPackage(shop.slug))) redirect("/package?all=1")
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
            basePath="/products"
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
