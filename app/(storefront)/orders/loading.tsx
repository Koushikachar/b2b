import { OrderListSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function OrdersLoading() {
  return (
    <BrandLoader label="Loading your orders" art="bird">
      <OrderListSkeleton />
    </BrandLoader>
  )
}
