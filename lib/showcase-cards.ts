import type { ProductCardData } from "@/components/storefront/product-card"

// Home rails only need the cover and buyer-facing card fields.
export function showcaseCards(products: ProductCardData[]): ProductCardData[] {
  return products.map((product) => ({
    id: product.id,
    title: product.title,
    unit: product.unit,
    moq: product.moq,
    negotiable: product.negotiable,
    images: product.images?.slice().sort((a, b) => a.sort - b.sort).slice(0, 1),
    mrp: product.mrp,
    is_out_of_stock: product.is_out_of_stock,
    stock_qty: product.stock_qty,
    store: product.store,
    is_winning: product.is_winning === true,
    is_hot_selling: product.is_hot_selling === true,
    pricing: product.pricing ? { customer_price: product.pricing.customer_price } : null,
  }))
}
