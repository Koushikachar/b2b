import { ProductDetailSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function ProductLoading() {
  return (
    <BrandLoader label="Loading product" art="globe">
      <div aria-hidden className="mx-auto w-full max-w-7xl px-4 py-5">
        <ProductDetailSkeleton />
      </div>
    </BrandLoader>
  )
}
