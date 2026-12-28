import { HugeiconsIcon } from "@hugeicons/react"
import { AiSparklesIcon } from "@hugeicons/core-free-icons"
import { shuffled } from "@/lib/shuffled"
import { createClient } from "@/lib/supabase/server"
import { getSessionUser } from "@/lib/auth/session"
import { getBuyerInterestCategoryIds } from "@/lib/buyer/queries"
import { getCachedMegaMenuCategories, getCachedRecommendedProducts } from "@/lib/storefront-cache"
import { getShopStore } from "@/shops/shared/current-shop"
import { getInterestAnswers } from "@/shops/shared/interests"
import { SectionHeader } from "@/components/storefront/section-header"
import { ProductCarousel } from "@/components/storefront/product-carousel"
import type { ProductCardData } from "@/components/storefront/product-card"

const RANDOM_POOL = 40

/** The categories the visitor said they sell most, in the shop they are in. */
async function answeredCategories() {
  const shop = await getShopStore()
  const answers = await getInterestAnswers(shop.slug)
  if (answers.length === 0) return []
  return (await getCachedMegaMenuCategories(shop.id)).filter((category) => answers.includes(category.slug))
}

/**
 * The categories the visitor said they sell most, then what they viewed or saved;
 * otherwise random products of this shop. Always real catalogue data. Checkout passes its
 * own `categoryIds` (cart + past orders) and excludes what is already in the cart.
 */
export async function RecommendedProductsSection({
  storeId = null,
  categoryIds: givenCategoryIds,
  excludeIds = [],
  title = "Recommended products",
  subtitle,
  limit = 8,
}: {
  storeId?: string | null
  categoryIds?: string[]
  excludeIds?: string[]
  title?: string
  subtitle?: string
  limit?: number
}) {
  let categoryIds = givenCategoryIds
  const answered = categoryIds ? [] : await answeredCategories()
  if (answered.length > 0) categoryIds = answered.map((category) => category.id)
  if (!categoryIds) {
    const supabase = await createClient()
    const user = await getSessionUser(supabase)
    categoryIds = user ? await getBuyerInterestCategoryIds(supabase, user.id, storeId ?? (await getShopStore()).id) : []
  }
  const exclude = new Set(excludeIds)
  // Fetch extra when excluding, so the row stays full after removing cart items.
  const usable = <T extends { id: string; is_out_of_stock?: boolean | null }>(list: T[]) =>
    // Never suggest something the buyer can't add to the cart.
    list.filter((product) => !exclude.has(product.id) && !product.is_out_of_stock)
  let products = categoryIds.length > 0
    ? usable(await getCachedRecommendedProducts(categoryIds, storeId, limit + exclude.size))
    : shuffled(usable(await getCachedRecommendedProducts([], storeId, RANDOM_POOL)))
  // Small categories: top up with the newest products so the row stays full.
  if (products.length < limit && categoryIds.length > 0) {
    const have = new Set(products.map((product) => product.id))
    const extra = usable(await getCachedRecommendedProducts([], storeId, limit * 2 + exclude.size))
    products = products.concat(extra.filter((product) => !have.has(product.id)))
  }
  products = products.slice(0, limit)

  if (products.length === 0) return null

  const cards: ProductCardData[] = products.map((product) => ({
    id: product.id,
    title: product.title,
    unit: product.unit,
    moq: product.moq,
    negotiable: product.negotiable,
    images: product.images,
    mrp: product.mrp,
    is_out_of_stock: product.is_out_of_stock,
    stock_qty: product.stock_qty,
    store: product.store,
    is_winning: product.is_winning,
    is_hot_selling: product.is_hot_selling,
    pricing: product.pricing
      ? { customer_price: product.pricing.customer_price }
      : null,
    pack_price: "pack_price" in product ? (product.pack_price as ProductCardData["pack_price"]) : null,
  }))

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-3 sm:py-4">
      <SectionHeader
        title={title}
        subtitle={
          subtitle ??
          (answered.length > 0
            ? `${answered.map((category) => category.name).join(", ")}: because you sell them most`
            : categoryIds.length > 0
              ? "Based on the categories you have viewed and saved"
              : "A new pick every visit")
        }
        icon={
          <HugeiconsIcon
            icon={AiSparklesIcon}
            strokeWidth={1.8}
            className="size-4"
          />
        }
        actionLabel="View all"
        actionHref="/products"
      />
      <ProductCarousel
        label={title}
        products={cards}
        sizes="(min-width: 1024px) 18vw, (min-width: 640px) 30vw, 46vw"
      />
    </section>
  )
}
