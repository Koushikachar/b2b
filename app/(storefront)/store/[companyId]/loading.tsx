import { StorePageSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function StoreLoading() {
  return (
    <BrandLoader label="Loading store" art="globe">
      <StorePageSkeleton />
    </BrandLoader>
  )
}
