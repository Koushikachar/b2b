import { ProductCarousel } from "@/components/storefront/product-carousel"
import type { ProductCardData } from "@/components/storefront/product-card"
import { SectionHeader } from "@/components/storefront/section-header"
import { parseCatalogueFilters } from "@/lib/catalogue"
import { getCachedCataloguePage, getCachedPromoCollections } from "@/lib/storefront-cache"
import type { ShopStore } from "@/shops/shared/current-shop"

/** Products per list, so a long first list never hides the next one. */
const PER_LIST = 5

/**
 * More to add, under the cart, always from the same shop. Core and Select show
 * their winning and hot selling products; Dropship its newest; Package has no such lists, so it
 * shows sample boxes and the packing goods that go with any box.
 */
export async function CartSuggestions({ shop, inCart }: { shop: ShopStore; inCart: string[] }) {
  const isPackage = shop.slug === "ecom-package"
  const isDropship = shop.slug === "dropshopping"
  const lists = isPackage
    ? await Promise.all(
        ["sample", "tape", "thermal"].map(async (q) => (await getCachedCataloguePage(parseCatalogueFilters({ q }), shop.id)).items),
      )
    : isDropship
    ? [(await getCachedCataloguePage(parseCatalogueFilters({ sort: "newest" }), shop.id)).items]
    : await getCachedPromoCollections(shop.id).then(({ winning, hotSelling }) => [winning, hotSelling])

  const seen = new Set(inCart)
  const products = (lists as unknown as ProductCardData[][]).flatMap((list) =>
    list
      .filter((product) => !product.is_out_of_stock && !seen.has(product.id))
      .slice(0, PER_LIST)
      .map((product) => (seen.add(product.id), product)),
  )
  if (products.length === 0) return null

  const title = isPackage ? "Add to your packing" : isDropship ? "New products" : "Winning and hot selling"
  return (
    <section className="mt-8">
      <SectionHeader title={title} subtitle={isPackage ? "Samples to try first, tape and labels" : isDropship ? "Just added to Dropship" : `Popular in ${shop.name} right now`} />
      <ProductCarousel label={title} products={products} />
    </section>
  )
}
