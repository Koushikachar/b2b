"use client"

import { useSyncExternalStore } from "react"

const ART = {
  globe: "/loading-globe.svg",
  bird: "/loading-bird.svg",
} as const

export type BrandLoaderArtName = keyof typeof ART

const subscribe = () => () => {}

/**
 * The loader illustration on client navigations only. While the server renders
 * or the page hydrates, React uses the server snapshot (false): the first page
 * load's fallback, replaced almost at once, never requests these large SVGs
 * (globe ~190 KB gzipped), keeping PageSpeed clean. Same-size space otherwise.
 */
export function BrandLoaderArt({ art }: { art: BrandLoaderArtName }) {
  const onClient = useSyncExternalStore(subscribe, () => true, () => false)
  if (!onClient) return <span aria-hidden className="block size-24" />
  // Plain <img>: an SVG needs no optimizer, and no preload is wanted.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={ART[art]} alt="" width={96} height={96} className="size-24" />
}
