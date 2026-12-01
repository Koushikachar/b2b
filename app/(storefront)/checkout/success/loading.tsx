import { OrderSuccessSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function CheckoutSuccessLoading() {
  return (
    <BrandLoader label="Confirming your order" art="bird">
      <OrderSuccessSkeleton />
    </BrandLoader>
  )
}
