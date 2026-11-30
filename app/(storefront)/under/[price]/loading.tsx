import { CatalogueSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"
import { Skeleton } from "@/components/ui/skeleton"

/**
 * Shown when an Under ₹X tile is tapped and the page takes a moment
 * (instead of the home page's skeleton).
 */
export default function UnderPriceLoading() {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-5">
      <BrandLoader label="Finding the best deals" art="bird">
        <div aria-hidden>
          <Skeleton className="h-8 w-48" />
          <Skeleton className="mt-2 mb-5 h-4 w-72 max-w-full" />
          <CatalogueSkeleton />
        </div>
      </BrandLoader>
    </div>
  )
}
