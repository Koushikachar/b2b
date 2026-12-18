import { unstable_cache } from "next/cache"
import { createClient } from "@supabase/supabase-js"
import { deliverySlot, type DeliveryVideo } from "@/lib/delivery-videos"
import { DeliveryVideoTrack } from "./delivery-video-track"
import { SectionHeader } from "@/components/storefront/section-header"
import {
  Carousel,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel"

/** Finished delivery clips, newest first (Direct2Hub's own and suppliers'). */
const getDeliveryVideos = unstable_cache(
  async () => {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data, error } = await supabase
      .from("delivery_videos")
      .select("company_id, video_path, poster_path")
      .eq("status", "ready")
      .not("video_path", "is", null)
      .order("created_at", { ascending: false })
      .limit(200)
    if (error) {
      console.error("delivery videos read failed:", error.message)
      return { all: [], initialSlot: 0 }
    }
    return { all: (data ?? []) as DeliveryVideo[], initialSlot: deliverySlot(Date.now()) }
  },
  ["delivery-videos-v3"],
  { revalidate: 600, tags: ["videos"] },
)

/**
 * "Delivered to our customers": real delivery videos as small cards in one
 * sideways row, so they never take over the page. Nothing loads until a
 * visitor taps play (poster only); hidden when there are none. On a product
 * page (`supplierId`), that supplier's own videos come first, then Direct2Hub's.
 */
export async function DeliveryVideosSection({ className, supplierId }: { className?: string; supplierId?: string | null }) {
  const { all, initialSlot } = await getDeliveryVideos()
  const videos = (
    supplierId
      ? [...all.filter((v) => v.company_id === supplierId), ...all.filter((v) => v.company_id === null)]
      : all
  )
  if (videos.length === 0) return null

  return (
    <section className={className ?? "mx-auto w-full max-w-7xl px-4 py-2"} aria-label="Delivered to our customers">
      <SectionHeader title="Delivered to our customers" />
      <p className="-mt-1 mb-2 text-sm text-muted-foreground">Real orders, filmed by the buyers who received them.</p>
      <Carousel opts={{ align: "start", loop: false, dragFree: true }} className="relative">
        <DeliveryVideoTrack videos={videos} supplierId={supplierId} initialSlot={initialSlot} />
        {videos.length > 1 ? (
          <>
            <CarouselPrevious className="-left-4 z-10 hidden size-9 border-border bg-card shadow-sm hover:bg-muted md:inline-flex" />
            <CarouselNext className="-right-4 z-10 hidden size-9 border-border bg-card shadow-sm hover:bg-muted md:inline-flex" />
          </>
        ) : null}
      </Carousel>
    </section>
  )
}
