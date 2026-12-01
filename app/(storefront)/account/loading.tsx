import { AccountSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function AccountLoading() {
  return (
    <BrandLoader label="Loading your account" art="bird">
      <AccountSkeleton />
    </BrandLoader>
  )
}
