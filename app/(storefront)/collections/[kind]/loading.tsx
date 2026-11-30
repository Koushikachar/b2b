import { ProductGridSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"
import { Skeleton } from "@/components/ui/skeleton"

/** Shown when "View all" (Winning / Hot Selling) is tapped and the page takes a moment. */
export default function CollectionLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5">
      <BrandLoader label="Loading products" art="bird">
        <div aria-hidden>
          <Skeleton className="h-8 w-56" />
          <Skeleton className="mt-2 mb-4 h-4 w-80 max-w-full" />
          <ProductGridSkeleton count={20} />
        </div>
      </BrandLoader>
    </div>
  )
}
