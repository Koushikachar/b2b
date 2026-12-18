import { expect, it } from "vitest"
import { deliverySlot, deliveryWindow } from "@/lib/delivery-videos"

const videos = Array.from({ length: 23 }, (_, i) => ({
  company_id: i < 2 ? "shop" : null, video_path: String(i), poster_path: null,
}))

it("rotates through clips beyond the first twenty at half-hour boundaries", () => {
  expect(deliverySlot(1799999)).toBe(0)
  expect(deliverySlot(1800000)).toBe(1)
  expect(deliveryWindow(videos, 0)).toEqual(videos.slice(0, 20))
  expect(deliveryWindow(videos, 1)).toEqual(videos.slice(1, 21))
  expect(deliveryWindow(videos, 23)).toEqual(deliveryWindow(videos, 0))
})

it("keeps supplier videos first and rotates shared clips independently", () => {
  const result = deliveryWindow(videos, 1, "shop")
  expect(result.slice(0, 3)).toEqual([videos[1], videos[0], videos[3]])
  expect(deliveryWindow(videos, 1, "other").every((v) => !v.company_id)).toBe(true)
  expect(deliveryWindow([], 1)).toEqual([])
})
