import { CatalogueSkeleton } from "@/components/storefront/skeletons"
import { BrandLoader } from "@/components/storefront/brand-loader"

export default function Loading() {
  return (
    <BrandLoader label="Loading deals" art="globe">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-5">
        <CatalogueSkeleton />
      </div>
    </BrandLoader>
  )
}
