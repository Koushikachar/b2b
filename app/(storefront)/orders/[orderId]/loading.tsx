import { OrderDetailSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function OrderDetailLoading() {
  return (
    <BrandLoader label="Loading your order" art="bird">
      <OrderDetailSkeleton />
    </BrandLoader>
  )
}
