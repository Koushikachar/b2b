import { ProductGridSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"
import { Skeleton } from "@/components/ui/skeleton"

/** Direct2Hub Select and its Winning / Hot selling pages, while they load. */
export default function SelectLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5">
      <BrandLoader label="Loading Select">
        <div aria-hidden>
          <Skeleton className="h-8 w-56" />
          <Skeleton className="mt-2 mb-4 h-4 w-80 max-w-full" />
          <ProductGridSkeleton count={12} />
        </div>
      </BrandLoader>
    </div>
  )
}
