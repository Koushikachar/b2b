import { CheckoutSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function CheckoutLoading() {
  return (
    <BrandLoader label="Loading checkout" art="bird">
      <CheckoutSkeleton />
    </BrandLoader>
  )
}
