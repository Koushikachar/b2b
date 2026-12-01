import { CartSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function CartLoading() {
  return (
    <BrandLoader label="Loading your cart" art="bird">
      <CartSkeleton />
    </BrandLoader>
  )
}
