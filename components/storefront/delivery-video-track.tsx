"use client"

import { useEffect, useState, type SyntheticEvent } from "react"
import { DELIVERY_INTERVAL, deliverySlot, deliveryWindow, type DeliveryVideo } from "@/lib/delivery-videos"
import { publicImageUrl } from "@/lib/storage"
import { CarouselContent, CarouselItem } from "@/components/ui/carousel"

function pauseOtherVideos(event: SyntheticEvent<HTMLDivElement>) {
  const playing = event.target
  if (!(playing instanceof HTMLVideoElement) || playing.paused) return

  for (const video of event.currentTarget.querySelectorAll("video")) {
    if (video !== playing && !video.paused) video.pause()
  }
}

export function DeliveryVideoTrack({ videos: pool, supplierId, initialSlot }: {
  videos: DeliveryVideo[]
  supplierId?: string | null
  initialSlot: number
}) {
  const [slot, setSlot] = useState(initialSlot)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (playing || pool.length < 2) return
    let timer: ReturnType<typeof setTimeout>
    function sync() {
      const now = Date.now()
      setSlot(deliverySlot(now))
      timer = setTimeout(sync, DELIVERY_INTERVAL - (now % DELIVERY_INTERVAL))
    }
    sync()
    return () => clearTimeout(timer)
  }, [playing, pool.length])

  const videos = deliveryWindow(pool, slot, supplierId)
  return (
    <CarouselContent
      className="-ml-2.5"
      onPlayCapture={(event) => {
        pauseOtherVideos(event)
        setPlaying(true)
      }}
      onPauseCapture={(event) => {
        setPlaying(Array.from(event.currentTarget.querySelectorAll("video")).some((video) => !video.paused))
      }}
    >
      {videos.map((video, i) => (
        <CarouselItem key={video.video_path} className="basis-35 pl-2.5 sm:basis-42.5">
          <video
            src={publicImageUrl("delivery_videos", video.video_path)}
            poster={video.poster_path ? publicImageUrl("delivery_videos", video.poster_path) : undefined}
            controls
            playsInline
            preload="none"
            aria-label={`Customer delivery video ${i + 1}`}
            className="aspect-9/16 w-full rounded-lg bg-muted object-cover"
          />
        </CarouselItem>
      ))}
    </CarouselContent>
  )
}
