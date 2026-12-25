import { getCachedFlaggedProducts } from "@/lib/storefront-cache"
import { SHOWCASE_BATCH, SHOWCASES, type ShowcaseKind } from "@/lib/showcase"
import { showcaseCards } from "@/lib/showcase-cards"
import { ShowcaseTabs } from "@/shops/core/showcase-tabs"

/**
 * Winning / Hot Selling as tabs over one product rail: one compact
 * section on every screen, never a half-empty panel. Tabs with no products
 * are hidden; the section disappears when all are empty.
 */
export async function HomeShowcaseSection({ storeId }: { storeId: string }) {
  const kinds = Object.keys(SHOWCASES) as ShowcaseKind[]
  const rows = (
    await Promise.all(
      kinds.map(async (kind) => {
        const products = await getCachedFlaggedProducts(SHOWCASES[kind].flag, storeId, SHOWCASE_BATCH)
        return { kind, cards: showcaseCards(products) }
      }),
    )
  ).filter((row) => row.cards.length > 0)

  if (rows.length === 0) return null
  return <ShowcaseTabs rows={rows} />
}
