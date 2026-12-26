import "server-only"

import { cookies } from "next/headers"
import { getCachedMegaMenuCategories } from "@/lib/storefront-cache"
import { getPackageTiles } from "@/shops/package/home"
import { getShopStoreBySlug } from "@/shops/shared/current-shop"
import type { ShopSlug } from "@/shops/shared/slugs"

/** "Which products do you sell most?": the answers one shop offers. */
export type InterestOption = {
  /** Core and Select: the category's slug. Package: the words its tile searches for. */
  value: string
  label: string
  href: string
}

export const OTHER_INTEREST = "other"
const MAX_OPTIONS = 5

/** Remembers the answer per shop; the shops never share it. */
export const interestCookie = (shop: ShopSlug) => `d2h_sells_${shop}`

/** The shop's biggest categories (Package: its first tiles), so the answers always have products. */
export async function getInterestOptions(shop: ShopSlug): Promise<InterestOption[]> {
  if (shop === "ecom-package") {
    const { categories } = await getPackageTiles()
    return categories
      .flatMap((tile) => {
        const words = tile.link_url?.match(/^\/package\?q=(.+)$/)?.[1]
        // Samples and logo printing are ways to buy, not things to sell in.
        return words && tile.title && !/^(sample|logo)$/.test(words)
          ? [{ value: decodeURIComponent(words), label: tile.title, href: tile.link_url as string }]
          : []
      })
      .slice(0, MAX_OPTIONS)
  }
  const store = await getShopStoreBySlug(shop)
  return (await getCachedMegaMenuCategories(store.id))
    .filter((category) => category.product_count > 0)
    .sort((a, b) => b.product_count - a.product_count)
    .slice(0, MAX_OPTIONS)
    .map(({ slug, name }) => ({ value: slug, label: name, href: `/category/${slug}` }))
}

/** What this visitor answered in this shop: an option, "other", or null when not asked yet. */
export async function getInterestAnswer(shop: ShopSlug): Promise<string | null> {
  return (await cookies()).get(interestCookie(shop))?.value ?? null
}
