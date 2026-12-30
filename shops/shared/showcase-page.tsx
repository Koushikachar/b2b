import { notFound } from "next/navigation"
import { getShowcasePage, getCachedStoreId } from "@/lib/storefront-cache"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"

import { SHOPS } from "@/shops/shared/slugs"
import { SHOWCASES, type ShowcaseKind } from "@/lib/showcase"
import { listingJsonLd } from "@/lib/seo"
import { serializeJsonLd } from "@/lib/json-ld"
import { SITE_URL } from "@/lib/site"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { ProductCard, type ProductCardData } from "@/components/storefront/product-card"
import { listingPath } from "@/lib/listing-page"

const PER_PAGE = 48

export async function ShowcasePage({ kind, page, shop = "d2h-core" }: {
  kind: ShowcaseKind
  page: number
  shop?: "d2h-core" | "d2h-select" | "dropshopping"
}) {
  const core = shop === "d2h-core"
  const { home, label } = SHOPS[shop]
  const config = SHOWCASES[kind]
  const storeId = await getCachedStoreId(shop)
  if (!storeId) notFound()
  const { total, products } = await getShowcasePage(config.flag, storeId, PER_PAGE, page)
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE))
  if (page > totalPages) notFound()
  const pageHref = (p: number) => listingPath((core ? "/collections/" : `${home}/`) + kind, p)

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5">
      <Breadcrumbs items={[{ label: core ? "Home" : label, href: home }, { label: config.title }]} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(listingJsonLd({
            siteUrl: SITE_URL,
            path: pageHref(page),
            name: config.title,
            crumbs: [{ name: core ? "Home" : label, path: home }, { name: config.title, path: pageHref(page) }],
            products: products.map((p) => ({ id: p.id as string, title: p.title as string })),
          })) }}
      />
      {/* The page's one h1 (search engines read it as the page topic). */}
      <h1 className="mt-2 text-xl font-bold tracking-tight md:text-2xl">{config.title}</h1>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">{config.pitch} Live wholesale prices from Direct2Hub.</p>
      {products.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Nothing here right now. Check back soon.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {products.map((product, index) => (
            <ProductCard
              key={product.id as string}
              product={product as unknown as ProductCardData}
              priority={index < 2}
            />
          ))}
        </div>
      )}
      {totalPages > 1 ? (
        <Pagination className="mt-5">
          <PaginationContent>
            {page > 1 ? (
              <PaginationItem>
                <PaginationPrevious href={pageHref(page - 1)} />
              </PaginationItem>
            ) : null}
            <PaginationItem>
              <span className="px-2 text-xs text-muted-foreground">
                Page {page} of {totalPages} · {total} products
              </span>
            </PaginationItem>
            {page < totalPages ? (
              <PaginationItem>
                <PaginationNext href={pageHref(page + 1)} />
              </PaginationItem>
            ) : null}
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  )
}
