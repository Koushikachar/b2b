import { AccountSubpageSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function Loading() {
  return (
    <BrandLoader label="Loading contact details" art="bird">
      <AccountSubpageSkeleton />
    </BrandLoader>
  )
}
