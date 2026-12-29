import { notFound } from "next/navigation"
import { getShowcasePage, getCachedStoreId } from "@/lib/storefront-cache"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"

import { SHOWCASES, type ShowcaseKind } from "@/lib/showcase"
import { listingJsonLd } from "@/lib/seo"
import { serializeJsonLd } from "@/lib/json-ld"
import { SITE_URL } from "@/lib/site"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { ProductCard, type ProductCardData } from "@/components/storefront/product-card"
import { listingPath } from "@/lib/listing-page"
import { BuyingGuide, GuideLink } from "@/shops/shared/buying-guide"

const PER_PAGE = 48

export async function ShowcasePage({ kind, page, select = false }: {
  kind: ShowcaseKind
  page: number
  select?: boolean
}) {
  const config = SHOWCASES[kind]
  const storeId = await getCachedStoreId(select ? "d2h-select" : "d2h-core")
  if (!storeId) notFound()
  const { total, products } = await getShowcasePage(config.flag, storeId, PER_PAGE, page)
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE))
  if (page > totalPages) notFound()
  const base = select ? "/select/" : "/collections/"
  const other: ShowcaseKind = kind === "winning" ? "hot-selling" : "winning"
  const pageHref = (p: number) => listingPath(base + kind, p)

  return (
    <>
    <div className="mx-auto w-full max-w-7xl px-4 py-5">
      <Breadcrumbs items={[{ label: select ? "Select" : "Home", href: select ? "/select" : "/core" }, { label: config.title }]} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(listingJsonLd({
            siteUrl: SITE_URL,
            path: pageHref(page),
            name: config.title,
            crumbs: [{ name: select ? "Select" : "Home", path: select ? "/select" : "/core" }, { name: config.title, path: pageHref(page) }],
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
    {page === 1 ? (
      <BuyingGuide
        title={`How to buy ${config.title.toLowerCase()} wholesale`}
        blocks={[
          { heading: `What is a ${config.tab.toLowerCase()} product?`, body: config.about },
          {
            heading: "Test first, then reorder",
            body: "Each product shows its price per piece and its minimum quantity. Order a small quantity, see how it sells, then order more. Every order comes with a GST invoice.",
          },
          {
            heading: "More to sell",
            body: (
              <>
                See <GuideLink href={base + other}>{SHOWCASES[other].title.toLowerCase()}</GuideLink>,{" "}
                <GuideLink href={select ? "/select/under/99" : "/under/99"}>products under ₹99</GuideLink> or{" "}
                <GuideLink href="/categories">all categories</GuideLink>.
              </>
            ),
          },
        ]}
      />
    ) : null}
    </>
  )
}
