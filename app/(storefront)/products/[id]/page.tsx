import { notFound, permanentRedirect } from "next/navigation"
import { getCachedProduct } from "@/lib/storefront-cache"
import { productPath } from "@/shops/shared/slugs"

/** Old address, still in links and search engines: every product now lives in its shop (/select/products/…). */
export default async function OldProductAddress({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const product = await getCachedProduct(id)
  if (!product) notFound()
  permanentRedirect(productPath(product.store_slug, id))
}
