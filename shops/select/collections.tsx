import { showcaseCards } from "@/lib/showcase-cards"
import { SELECT_ROW_FIRST } from "@/lib/showcase"
import { SHOPS } from "@/shops/shared/slugs"
import {
  getCachedDealsStoreId,
  getCachedPromoCollections,
  getCachedPromoEvents,
} from "@/lib/storefront-cache"
import {
  HOT_SELLING_COLLECTION,
  PRICE_LIMITS,
  WINNING_COLLECTION,
  isPromoEventLive,
  underPriceCollection,
} from "@/lib/promotions"
import type { ProductCardData } from "@/components/storefront/product-card"
import {
  PriceShortcut,
  PromoCollectionCard,
  PromoEventCard,
} from "@/shops/select/promo-cards"

/** Select promotions share one cached catalogue read. */
export async function SelectPromotionalCollections({ shop = "d2h-select" }: { shop?: "d2h-select" | "dropshopping" }) {
  const selectStoreId = await getCachedDealsStoreId(shop)
  // The deals' own links are Select's; Dropship has the same pages under its home.
  const inShop = <T extends { href: string }>(config: T): T => ({ ...config, href: config.href.replace("/select", SHOPS[shop].home) })

  if (!selectStoreId) return null

  const [collections, events] = await Promise.all([
    getCachedPromoCollections(selectStoreId),
    getCachedPromoEvents(),
  ])
  const liveEvent = events.find((event) => isPromoEventLive(event)) ?? null

  return (
    <section aria-label="Deals" className="mx-auto w-full max-w-7xl space-y-4 px-4 pt-2 pb-3 md:py-4">
      <nav aria-label="Shop by price" className="grid grid-cols-4 gap-2.5 md:gap-4">
        {PRICE_LIMITS.map((limit) => (
          <PriceShortcut key={limit} config={inShop(underPriceCollection(limit))}
            products={collections.under[limit] as unknown as ProductCardData[]} />
        ))}
      </nav>
      <div className="grid gap-4 md:grid-cols-2">
        <PromoCollectionCard config={inShop(WINNING_COLLECTION)} shop={shop}
          products={showcaseCards(collections.winning.slice(0, SELECT_ROW_FIRST) as unknown as ProductCardData[])} priority />
        <PromoCollectionCard config={inShop(HOT_SELLING_COLLECTION)} shop={shop}
          products={showcaseCards(collections.hotSelling.slice(0, SELECT_ROW_FIRST) as unknown as ProductCardData[])} />
      </div>
      {liveEvent ? <PromoEventCard event={liveEvent} /> : null}
    </section>
  )
}
