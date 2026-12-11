"use client"

import type { ReactNode, SyntheticEvent } from "react"
import { CarouselContent } from "@/components/ui/carousel"

function pauseOtherVideos(event: SyntheticEvent<HTMLDivElement>) {
  const playing = event.target
  if (!(playing instanceof HTMLVideoElement) || playing.paused) return

  for (const video of event.currentTarget.querySelectorAll("video")) {
    if (video !== playing && !video.paused) video.pause()
  }
}

export function DeliveryVideoTrack({ children }: { children: ReactNode }) {
  return (
    <CarouselContent className="-ml-2.5" onPlayCapture={pauseOtherVideos}>
      {children}
    </CarouselContent>
  )
}
