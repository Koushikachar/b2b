import { ShopLink } from "@/components/storefront/shop-link"
import { Suspense } from "react"
import Link from "next/link"
import type { Metadata } from "next"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { getCachedMegaMenuCategories } from "@/lib/storefront-cache"
import { getPackageTiles, PackageOutOfStockLink, PackageTiles } from "@/shops/package/home"
import { previewingPackage } from "@/shops/package/local-preview"
import { getShopStore, getShopStoreBySlug } from "@/shops/shared/current-shop"
import { publicTransformedImageUrl } from "@/lib/storage"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { ProductImage } from "@/components/storefront/product-image"
import { CategoryPageGridSkeleton } from "@/components/storefront/skeletons"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { DEFAULT_OG_IMAGE } from "@/lib/seo"

const CATEGORY_GRID = "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"

const CATEGORY_IMAGE_SIZES =
  "(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw"

const CATEGORIES_DESCRIPTION =
  "Shop by category on Direct2Hub: car accessories, kitchen & dining, home essentials, beauty & personal care, toys, tools and more, from Indian suppliers."

export const metadata: Metadata = {
  title: "Product Categories for Online Sellers",
  description: CATEGORIES_DESCRIPTION,
  alternates: { canonical: "/categories" },
  openGraph: {
    title: "Product Categories for Online Sellers",
    description: CATEGORIES_DESCRIPTION,
    url: "/categories",
    images: [DEFAULT_OG_IMAGE],
  },
}

function categoryImageUrl(path: string | null) {
  if (!path) return null
  return publicTransformedImageUrl("category_images", path, {
    width: 640,
    height: 480,
  })
}

async function CategoriesSummary() {
  const categories = await getCachedMegaMenuCategories((await getShopStore()).id)
  const totalProducts = categories.reduce((sum, c) => sum + c.product_count, 0)

  return (
    <p className="mt-1 text-sm text-muted-foreground">
      {categories.length} categor
      {categories.length === 1 ? "y" : "ies"} ·{" "}
      {totalProducts.toLocaleString("en-IN")} products from suppliers
    </p>
  )
}

async function CategoryGrid() {
  const categories = await getCachedMegaMenuCategories((await getShopStore()).id)

  if (categories.length === 0) {
    return (
      <div className="py-16">
        <Empty>
          <EmptyTitle>No categories yet</EmptyTitle>
          <EmptyDescription>
            Categories appear here as they are created.
          </EmptyDescription>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<ShopLink href="/products" />}
            className="mt-3"
          >
            Browse all products
          </Button>
        </Empty>
      </div>
    )
  }

  return (
    <div className={CATEGORY_GRID}>
      {categories.map((cat, index) => (
        <Card
          key={cat.id}
          className="group h-full !gap-0 overflow-hidden border-border !py-0 transition-shadow [--card-spacing:--spacing(3)] hover:shadow-md"
        >
          <Link href={`/category/${cat.slug}`} className="block press">
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
              <ProductImage
                fit="cover"
                src={categoryImageUrl(cat.image_path)}
                alt=""
                priority={index < 4}
                sizes={CATEGORY_IMAGE_SIZES}
              />
            </div>

            <CardHeader className="gap-1 pt-2.5">
              <CardTitle className="flex items-start justify-between gap-2 text-sm leading-snug font-semibold tracking-tight">
                <span className="line-clamp-2">{cat.name}</span>
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  strokeWidth={2}
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary"
                />
              </CardTitle>
              <CardDescription className="text-xs">
                {cat.product_count} product
                {cat.product_count === 1 ? "" : "s"}
              </CardDescription>
            </CardHeader>
          </Link>
        </Card>
      ))}
    </div>
  )
}

export default async function CategoriesPage() {
  const { slug } = await getShopStore()
  if (slug === "ecom-package" || (await previewingPackage(slug))) return <PackageCategories />

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Categories" }]} />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 pb-4">
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            Marketplace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Browse categories
          </h1>
          {/* Counts need the same category read as the grid, so they stream in
              with it instead of holding up the heading and controls. */}
          <Suspense fallback={<Skeleton className="mt-1 h-5 w-80 max-w-full" />}>
            <CategoriesSummary />
          </Suspense>
        </div>

        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<ShopLink href="/products" />}
        >
          All products
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            strokeWidth={2}
            data-icon="inline-end"
          />
        </Button>
      </div>
      <Separator className="mb-5" />

      <Suspense fallback={<CategoryPageGridSkeleton />}>
        <CategoryGrid />
      </Suspense>
    </div>
  )
}

/** Package sells one kind of thing: its categories are the box, bag and tape tiles of its home page. */
async function PackageCategories() {
  const [{ categories, industries }, shop] = await Promise.all([getPackageTiles(), getShopStoreBySlug("ecom-package")])
  return (
    <div className="mx-auto w-full max-w-7xl pt-5">
      <div className="px-4">
        <Breadcrumbs items={[{ label: "Home", href: "/package" }, { label: "Categories" }]} />
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Packaging categories</h1>
      </div>
      <PackageTiles title="Shop by category" tiles={categories} />
      <PackageOutOfStockLink storeId={shop.id} />
      <PackageTiles title="Shop by industry" tiles={industries} />
    </div>
  )
}
