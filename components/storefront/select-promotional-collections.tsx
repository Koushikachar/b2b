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
} from "@/components/storefront/promo-cards"

/** Select promotions share one cached catalogue read. */
export async function SelectPromotionalCollections() {
  const selectStoreId = await getCachedDealsStoreId()

  const [collections, events] = await Promise.all([
    getCachedPromoCollections(selectStoreId),
    getCachedPromoEvents(),
  ])
  const liveEvent = events.find((event) => isPromoEventLive(event)) ?? null

  return (
    <section aria-label="Deals" className="mx-auto w-full max-w-7xl space-y-3 px-4 pt-2 pb-3 sm:space-y-4 sm:py-4">
      <nav aria-label="Shop by price" className="grid grid-cols-4 gap-2.5">
        {PRICE_LIMITS.map((limit) => (
          <PriceShortcut key={limit} config={underPriceCollection(limit)}
            products={collections.under[limit] as unknown as ProductCardData[]} />
        ))}
      </nav>
      <div className="grid gap-5 md:grid-cols-2 md:gap-6">
        <PromoCollectionCard config={WINNING_COLLECTION}
          products={collections.winning as unknown as ProductCardData[]} priority />
        <PromoCollectionCard config={HOT_SELLING_COLLECTION}
          products={collections.hotSelling as unknown as ProductCardData[]} priority />
      </div>
      {liveEvent ? <PromoEventCard event={liveEvent} /> : null}
    </section>
  )
}
