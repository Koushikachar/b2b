import "server-only"

import { cookies } from "next/headers"
import type { SupabaseClient } from "@supabase/supabase-js"
import { QUESTION_PAUSE_COOKIE, nextQuestion, type BuyerQuestion } from "@/lib/buyer/questions"
import { OUT_OF_STOCK } from "@/lib/stock"
import { publicTransformedImageUrl } from "@/lib/storage"
import { getCachedMegaMenuCategories } from "@/lib/storefront-cache"
import { createAdminClient } from "@/lib/supabase/admin"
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

/** The short question to ask this customer now; null while one was asked in the last day. */
export async function getOpenQuestion(supabase: SupabaseClient, buyerId: string): Promise<BuyerQuestion | null> {
  if ((await cookies()).has(QUESTION_PAUSE_COOKIE)) return null
  const { data, error } = await supabase.from("buyer_answers").select("question").eq("buyer_id", buyerId)
  if (error) {
    console.error("getOpenQuestion failed:", error.code)
    return null
  }
  return nextQuestion(data.map((row) => row.question as string))
}

/** Answered in this browser, or by this customer on any other phone or computer: not asked again. */
export async function hasAnsweredInterest(shop: ShopSlug, buyerId: string | null): Promise<boolean> {
  if ((await getInterestAnswers(shop)).length > 0) return true
  if (!buyerId) return false
  const store = await getShopStoreBySlug(shop)
  // Customers may not read the table, so the server looks up this one customer's row.
  const { data, error } = await createAdminClient()
    .from("shop_interests")
    .select("choice")
    .eq("store_id", store.id)
    .eq("buyer_id", buyerId)
    .limit(1)
  if (error) console.error("hasAnsweredInterest failed:", error.code)
  // Unknown counts as answered: better not to ask than to ask someone twice.
  return Boolean(error) || (data ?? []).length > 0
}
