import { CatalogueSkeleton } from "@/components/storefront/skeletons"
import { Skeleton } from "@/components/ui/skeleton"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function ProductsLoading() {
  return (
    <BrandLoader label="Loading products" art="globe">
      <div aria-hidden className="mx-auto w-full max-w-[1440px] px-4 py-5">
        <Skeleton className="h-4 w-40" />
        <div className="mt-4">
          <CatalogueSkeleton />
        </div>
      </div>
    </BrandLoader>
  )
}
