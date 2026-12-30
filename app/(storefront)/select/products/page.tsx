import type { CatalogueSearchParams } from "@/lib/catalogue"
import { ProductsRoute, productsMetadata } from "@/shops/shared/products-route"

export const metadata = productsMetadata("d2h-select")

export default function Page({ searchParams }: { searchParams: Promise<CatalogueSearchParams> }) {
  return <ProductsRoute searchParams={searchParams} shop="d2h-select" />
}
