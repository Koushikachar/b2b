import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getCachedFlaggedCount, getCachedFlaggedProducts, getCachedStoreId } from "@/lib/storefront-cache"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"

const PER_PAGE = 48
import { SHOWCASES, isShowcaseKind } from "@/lib/showcase"
import { listingJsonLd } from "@/lib/seo"
import { serializeJsonLd } from "@/lib/json-ld"
import { SITE_URL } from "@/lib/site"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { ProductCard, type ProductCardData } from "@/components/storefront/product-card"

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const { kind } = await params
  // Streaming already sent 200, so keep unknown kinds out of search results.
  if (!isShowcaseKind(kind)) return { robots: { index: false, follow: false } }
  return {
    title: { absolute: SHOWCASES[kind].seoTitle },
    description: `${SHOWCASES[kind].title} on Direct2Hub: ${SHOWCASES[kind].pitch.replace(/\.$/, "").toLowerCase()}. Live wholesale prices, low MOQs, GST invoices and 5–7 day delivery.`,
    alternates: { canonical: `/collections/${kind}` },
  }
}

/** "View all" for a home showcase row (Core store). */
export default async function CollectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const { kind } = await params
  if (!isShowcaseKind(kind)) notFound()
  const config = SHOWCASES[kind]
  const storeId = await getCachedStoreId("d2h-core")
  const total = await getCachedFlaggedCount(config.flag, storeId)
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE))
  const page = Math.min(totalPages, Math.max(1, Math.floor(Number((await searchParams).page)) || 1))
  const products = await getCachedFlaggedProducts(config.flag, storeId, PER_PAGE, page)
  const pageHref = (p: number) => (p > 1 ? `/collections/${kind}?page=${p}` : `/collections/${kind}`)

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: config.title }]} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(listingJsonLd({
            siteUrl: SITE_URL,
            path: `/collections/${kind}`,
            name: config.title,
            crumbs: [{ name: "Home", path: "/" }, { name: config.title, path: `/collections/${kind}` }],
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
