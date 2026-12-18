export type DeliveryVideo = { company_id: string | null; video_path: string; poster_path: string | null }

export const DELIVERY_INTERVAL = 30 * 60 * 1000
export const deliverySlot = (now: number) => Math.floor(now / DELIVERY_INTERVAL)

/** Rotate each priority group before taking the visible window. */
export function deliveryWindow(videos: DeliveryVideo[], slot: number, supplierId?: string | null) {
  function rotate(group: DeliveryVideo[]) {
    if (group.length < 2) return group
    const start = slot % group.length
    return [...group.slice(start), ...group.slice(0, start)]
  }
  if (!supplierId) return rotate(videos).slice(0, 20)
  const own = videos.filter((v) => v.company_id === supplierId)
  const shared = videos.filter((v) => v.company_id === null)
  return [...rotate(own), ...rotate(shared)].slice(0, 20)
}
