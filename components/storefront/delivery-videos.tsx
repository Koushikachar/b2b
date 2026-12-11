import { unstable_cache } from "next/cache"
import { createClient } from "@supabase/supabase-js"
import { publicImageUrl } from "@/lib/storage"
import { DeliveryVideoTrack } from "./delivery-video-track"
import { SectionHeader } from "@/components/storefront/section-header"
import {
  Carousel,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel"

const BUCKET = "delivery_videos"
const MAX = 20

type Video = { company_id: string | null; video_path: string; poster_path: string | null }

/** Finished delivery clips, newest first (Direct2Hub's own and suppliers'). */
const getDeliveryVideos = unstable_cache(
  async (): Promise<Video[]> => {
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
      return []
    }
    return (data ?? []) as Video[]
  },
  ["delivery-videos-v2"],
  { revalidate: 600, tags: ["videos"] },
)

/**
 * "Delivered to our customers": real delivery videos as small cards in one
 * sideways row, so they never take over the page. Nothing loads until a
 * visitor taps play (poster only); hidden when there are none. On a product
 * page (`supplierId`), that supplier's own videos come first, then Direct2Hub's.
 */
export async function DeliveryVideosSection({ className, supplierId }: { className?: string; supplierId?: string | null }) {
  const all = await getDeliveryVideos()
  const videos = (
    supplierId
      ? [...all.filter((v) => v.company_id === supplierId), ...all.filter((v) => v.company_id === null)]
      : all
  ).slice(0, MAX)
  if (videos.length === 0) return null

  return (
    <section className={className ?? "mx-auto w-full max-w-7xl px-4 py-2"} aria-label="Delivered to our customers">
      <SectionHeader title="Delivered to our customers" />
      <p className="-mt-1 mb-2 text-sm text-muted-foreground">Real orders, filmed by the buyers who received them.</p>
      <Carousel opts={{ align: "start", loop: false, dragFree: true }} className="relative">
        <DeliveryVideoTrack>
          {videos.map((video, i) => (
            <CarouselItem key={video.video_path} className="basis-35 pl-2.5 sm:basis-42.5">
              <video
                src={publicImageUrl(BUCKET, video.video_path)}
                poster={video.poster_path ? publicImageUrl(BUCKET, video.poster_path) : undefined}
                controls
                playsInline
                preload="none"
                aria-label={`Customer delivery video ${i + 1}`}
                className="aspect-9/16 w-full rounded-lg bg-muted object-cover"
              />
            </CarouselItem>
          ))}
        </DeliveryVideoTrack>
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
