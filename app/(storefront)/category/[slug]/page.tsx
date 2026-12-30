import { ShopLink } from "@/components/storefront/shop-link"
import { listingPage, listingPath, listingTitle } from "@/lib/listing-page"
import { OUT_OF_STOCK } from "@/lib/stock"
import { Suspense } from "react"
import Image from "next/image"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { getShopStore } from "@/shops/shared/current-shop"
import { publicTransformedImageUrl } from "@/lib/storage"
import {
  getCachedCategoryBySlug,
  getCachedCategoryProductCount,
  getCachedProducts,
} from "@/lib/storefront-cache"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import {
  ProductCard,
  type ProductCardData,
} from "@/components/storefront/product-card"
import { ProductGridSkeleton } from "@/components/storefront/skeletons"
import { DEFAULT_OG_IMAGE, listingJsonLd } from "@/lib/seo"
import { serializeJsonLd } from "@/lib/json-ld"
import { SITE_URL } from "@/lib/site"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { categorySeoDescription, categorySeoTitle } from "@/lib/category-seo"

export async function generateMetadata({
  params,
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const category = await getCachedCategoryBySlug(slug)
  const name = (category?.name as string | undefined) ?? slug
  const page = listingPage((await searchParams).page)
  const title = listingTitle(categorySeoTitle(slug, name), page)
  const url = listingPath(`/category/${slug}`, page)
  const description = categorySeoDescription(name)
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(slug === OUT_OF_STOCK.slug ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title,
      description,
      url,
      images: [DEFAULT_OG_IMAGE],
    },
  }
}

async function CategoryProductListings({
  slug,
  name,
  page,
  listings,
}: {
  slug: string
  name: string
  page: number
  listings: ReturnType<typeof getCachedProducts>
}) {
  const { products, totalPages } = await listings

  if (page > 1 && page > totalPages) notFound()

  function buildPageUrl(p: number) {
    return listingPath(`/category/${slug}`, p)
  }

  return (
    <>
      {products.length === 0 ? (
        <div className="py-16">
          <Empty>
            <EmptyTitle>{slug === OUT_OF_STOCK.slug ? "Everything is in stock" : "No products in this category yet"}</EmptyTitle>
            <EmptyDescription>
              {slug === OUT_OF_STOCK.slug ? "Sold-out products appear here until they are back." : "Suppliers haven't listed products here yet."}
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
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {/* The listed products + breadcrumbs, for search and AI engines. */}
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(listingJsonLd({
                shop: (await getShopStore()).slug,
                siteUrl: SITE_URL,
                path: buildPageUrl(page),
                name: categorySeoTitle(slug, name),
                crumbs: [
                  { name: "Home", path: "/" },
                  { name: "Categories", path: "/categories" },
                  { name, path: `/category/${slug}` },
                ],
                products: products.map((p) => ({ id: p.id as string, title: p.title as string })),
              })) }}
          />
          {products.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product as ProductCardData}
              priority={index === 0}
              sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-5">
          <Pagination>
            <PaginationContent>
              {page > 1 && (
                <PaginationItem>
                  <PaginationPrevious href={buildPageUrl(page - 1)} />
                </PaginationItem>
              )}
              {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                const p = i + 1
                return (
                  <PaginationItem key={p}>
                    <PaginationLink
                      href={buildPageUrl(p)}
                      isActive={p === page}
                    >
                      {p}
                    </PaginationLink>
                  </PaginationItem>
                )
              })}
              {page < totalPages && (
                <PaginationItem>
                  <PaginationNext href={buildPageUrl(page + 1)} />
                </PaginationItem>
              )}
            </PaginationContent>
          </Pagination>
        </div>
      )}
    </>
  )
}

async function CategoryProductCount({ categoryId, storeId }: { categoryId: string; storeId: string }) {
  const productCount = await getCachedCategoryProductCount(categoryId, storeId)

  return (
    <p className="text-sm text-muted-foreground">
      {productCount} product{productCount !== 1 ? "s" : ""}
    </p>
  )
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const { slug } = await params
  const sp = await searchParams
  const page = listingPage(sp.page)
  const shop = await getShopStore()

  // Listings only need the slug, so start that query before the category row
  // resolves instead of waiting for it and then streaming.
  const listings = getCachedProducts({
    categorySlug: slug,
    page,
    perPage: 24,
    storeId: shop.id,
  })

  const category = await getCachedCategoryBySlug(slug)
  if (!category) notFound()

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5">
      <Breadcrumbs items={[{ label: "Home", href: shop.homeHref }, { label: "Categories", href: "/categories" }, { label: category.name }]} />

      {/* Category header */}
      <div className="mb-5 flex items-center gap-4 pb-4">
        {category.image_path && (
          <div className="relative size-16 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
            <Image
              src={publicTransformedImageUrl(
                "category_images",
                category.image_path,
                { width: 128, height: 128 },
              )}
              alt={category.name}
              fill
              priority
              sizes="64px"
              className="object-cover"
            />
          </div>
        )}
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{category.name}</h1>
          <Suspense fallback={<Skeleton className="h-5 w-40" />}>
            <CategoryProductCount categoryId={category.id} storeId={shop.id} />
          </Suspense>
        </div>
      </div>
      <Separator className="mb-5" />

      <Suspense fallback={<ProductGridSkeleton count={20} />}>
        <CategoryProductListings slug={slug} name={category.name as string} page={page} listings={listings} />
      </Suspense>
    </div>
  )
}
