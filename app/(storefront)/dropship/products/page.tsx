import type { CatalogueSearchParams } from "@/lib/catalogue"
import { ProductsRoute, productsMetadata } from "@/shops/shared/products-route"

export const metadata = productsMetadata("dropshopping")

export default function Page({ searchParams }: { searchParams: Promise<CatalogueSearchParams> }) {
  return <ProductsRoute searchParams={searchParams} shop="dropshopping" />
}
