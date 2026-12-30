import "server-only"

import { cookies } from "next/headers"
import { OUT_OF_STOCK } from "@/lib/stock"
import { publicTransformedImageUrl } from "@/lib/storage"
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
  /** The category's own photo (Dashboard, Categories). */
  image?: string | null
}

export const OTHER_INTEREST = "other"
const MAX_PACKAGE_OPTIONS = 5

/** Remembers the answers (comma separated) per shop; the shops never share it. */
export const interestCookie = (shop: ShopSlug) => `d2h_sells_${shop}`

/** All the shop's categories with products, biggest first (Package: its first tiles). */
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
      .slice(0, MAX_PACKAGE_OPTIONS)
  }
  const store = await getShopStoreBySlug(shop)
  return (await getCachedMegaMenuCategories(store.id))
    .filter((category) => category.product_count > 0 && category.slug !== OUT_OF_STOCK.slug)
    .sort((a, b) => b.product_count - a.product_count)
    .map(({ slug, name, image_path }) => ({
      value: slug,
      label: name,
      href: `/category/${slug}`,
      image: image_path ? publicTransformedImageUrl("category_images", image_path, { width: 320, height: 320 }) : null,
    }))
}

/** What this visitor answered in this shop: options and/or "other"; empty when not answered yet. */
export async function getInterestAnswers(shop: ShopSlug): Promise<string[]> {
  return ((await cookies()).get(interestCookie(shop))?.value ?? "").split(",").filter(Boolean)
}
