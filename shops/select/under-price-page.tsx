import { Suspense } from "react"
import { notFound } from "next/navigation"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { formatMoney } from "@/lib/format"
import { parsePriceLimit, priceBand, type PriceLimit } from "@/lib/promotions"
import { getCachedDealsStoreId, getCachedProducts } from "@/lib/storefront-cache"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { CatalogueSection } from "@/components/storefront/catalogue-section"
import { CatalogueSkeleton } from "@/components/storefront/skeletons"
import { CREDIT_SHOP, SHOPS } from "@/shops/shared/slugs"

type PriceShop = "d2h-select" | "dropshopping"

type Props = {
  params: Promise<{ price: string }>
  searchParams: Promise<CatalogueSearchParams>
}

/** "See all Under ₹X": the shared infinite catalogue capped at the bucket price. */
export async function UnderPricePage({ params, searchParams, shop }: Props & { shop: PriceShop }) {
  const { home, label } = SHOPS[shop]
  const credits = shop === CREDIT_SHOP
  const [{ price }, sp] = await Promise.all([params, searchParams])
  const limit = parsePriceLimit(price)
  if (!limit) notFound()

  // Breadcrumbs paint at once; the store/band lookups stream with the list.
  return (
    <div className="min-h-full bg-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-5">
        <Breadcrumbs
          items={[
            { label: `Direct2Hub ${label}`, href: home },
            { label: `Under ${formatMoney(limit, credits)}` },
          ]}
        />
        <Suspense fallback={<CatalogueSkeleton />}>
          <UnderPriceCatalogue limit={limit} sp={sp} shop={shop} />
        </Suspense>
      </div>
    </div>
  )
}

async function UnderPriceCatalogue({ limit, sp, shop }: { limit: PriceLimit; sp: CatalogueSearchParams; shop: PriceShop }) {
  const { home, label } = SHOPS[shop]
  const under = formatMoney(limit, shop === CREDIT_SHOP)
  // The bucket is the page's identity: a narrower price filter is honoured,
  // a wider one is clamped back to the bucket.
  const requested = Number(Array.isArray(sp.maxPrice) ? sp.maxPrice[0] : sp.maxPrice)
  const maxPrice =
    Number.isFinite(requested) && requested >= 0 ? Math.min(requested, limit) : limit

  // This shop's own products only (cached id lookup).
  const storeId = await getCachedDealsStoreId(shop)
  if (!storeId) notFound()

  // Own price band first (Under ₹29 = above ₹9 up to ₹29); the whole "≤ ₹X"
  // range only when the band is empty. A buyer-set minPrice always wins.
  const band = priceBand(limit)
  const requestedMin = Array.isArray(sp.minPrice) ? sp.minPrice[0] : sp.minPrice
  let minPrice = requestedMin
  // The band probe only knows the bucket, so it applies only to the plain
  // bucket view: no buyer price cap and no other filters (category, search…),
  // which it would otherwise ignore and over-narrow.
  const otherFilters = Object.keys(sp).some((key) => !["sort", "page"].includes(key))
  if (minPrice == null && band.minPrice != null && maxPrice === limit && !otherFilters) {
    const inBand = await getCachedProducts({
      minPrice: band.minPrice,
      maxPrice: limit,
      perPage: 1,
      sort: "newest",
      storeId,
    })
    if (inBand.total > 0) minPrice = String(band.minPrice)
  }

  return (
    <CatalogueSection
      searchParams={{
        ...sp,
        maxPrice: String(maxPrice),
        ...(minPrice != null ? { minPrice } : {}),
      }}
      basePath={`${home}/under/${limit}`}
      title={`Under ${under}`}
      description={`Direct2Hub ${label} products up to ${under}, with live pricing.`}
      headingLevel="h1"
      storeId={storeId}
      priceExitPath="/products"
    />
  )
}
