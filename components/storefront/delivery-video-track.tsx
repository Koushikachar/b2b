"use client"

import { useEffect, useRef, useState, type SyntheticEvent } from "react"
import { getImageProps } from "next/image"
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

/** The cover picture at card size, not the full camera frame. */
const posterUrl = (path: string) =>
  getImageProps({ src: publicImageUrl("delivery_videos", path), alt: "", width: 170, height: 302 }).props.src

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

  // A video cover has no lazy loading of its own, so 20 of them held back the page's first photos.
  const firstVideo = useRef<HTMLVideoElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (!firstVideo.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setNear(true)
      observer.disconnect()
    }, { rootMargin: "400px" })
    observer.observe(firstVideo.current)
    return () => observer.disconnect()
  }, [])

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
            ref={i === 0 ? firstVideo : undefined}
            src={publicImageUrl("delivery_videos", video.video_path)}
            poster={near && video.poster_path ? posterUrl(video.poster_path) : undefined}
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
