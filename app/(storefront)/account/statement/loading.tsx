import { AccountSubpageSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function Loading() {
  return (
    <BrandLoader label="Loading your statement" art="bird">
      <AccountSubpageSkeleton />
    </BrandLoader>
  )
}
