import { KpiRowSkeleton, PageHeaderSkeleton } from "@/components/dashboard/skeletons"
import { Skeleton } from "@/components/ui/skeleton"

/** Carts and Checkouts have the same shape: numbers, then a card for each customer. */
export default function CartsLoading() {
  return (
    <div aria-hidden className="flex w-full flex-col gap-4">
      <PageHeaderSkeleton />
      <KpiRowSkeleton />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-60 w-full rounded-2xl" />
      ))}
    </div>
  )
}
