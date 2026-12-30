"use client"

import { useEffect, useRef, useState, type PointerEvent } from "react"
import { usePathname } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { WhatsappIcon } from "@hugeicons/core-free-icons"
import { d2hWhatsappLink } from "@/lib/orders/whatsapp-link"
import { SHOPS, withoutShop, type ShopSlug } from "@/shops/shared/slugs"

const PLACE_KEY = "d2h:whatsapp-place"
const EDGE = 12
/** A finger moves a little while tapping; more than this is a drag. */
const DRAG_PX = 6

type Place = { x: number; y: number }

/** Keeps the whole button on the screen. */
export function clampPlace(place: Place, size: number, width: number, height: number): Place {
  const within = (value: number, max: number) => Math.min(Math.max(value, EDGE), Math.max(max - size - EDGE, EDGE))
  return { x: within(place.x, width), y: within(place.y, height) }
}

/**
 * WhatsApp help on every shop page. Starts at the bottom right, above the phone
 * menu; it can be dragged anywhere on the screen and stays there. The message
 * names the shop, and the product when one is open.
 */
export function WhatsAppButton({ shop }: { shop: ShopSlug }) {
  const pathname = usePathname() ?? "/"
  const ref = useRef<HTMLAnchorElement>(null)
  const drag = useRef<{ dx: number; dy: number; startX: number; startY: number; moved: boolean } | null>(null)
  const justDragged = useRef(false)
  const latest = useRef<Place | null>(null)
  const [place, setPlace] = useState<Place | null>(null)

  const fit = (next: Place) => clampPlace(next, ref.current?.offsetWidth ?? 56, document.documentElement.clientWidth, window.innerHeight)

  useEffect(() => {
    const restore = () => {
      try {
        const saved = JSON.parse(localStorage.getItem(PLACE_KEY) ?? "null") as Place | null
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) setPlace(fit(saved))
      } catch {
        // Storage blocked or damaged: the starting corner is fine.
      }
    }
    restore()
    // Turning the phone or resizing the window must not leave it off screen.
    const refit = () => setPlace((current) => current && fit(current))
    window.addEventListener("resize", refit)
    return () => window.removeEventListener("resize", refit)
  }, [])

  function onPointerDown(event: PointerEvent<HTMLAnchorElement>) {
    if (event.button !== 0) return
    const box = event.currentTarget.getBoundingClientRect()
    drag.current = { dx: event.clientX - box.left, dy: event.clientY - box.top, startX: event.clientX, startY: event.clientY, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent<HTMLAnchorElement>) {
    const d = drag.current
    if (!d || event.buttons === 0) return
    if (!d.moved && Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < DRAG_PX) return
    d.moved = true
    latest.current = fit({ x: event.clientX - d.dx, y: event.clientY - d.dy })
    setPlace(latest.current)
  }

  function onPointerEnd() {
    if (drag.current?.moved) {
      try {
        localStorage.setItem(PLACE_KEY, JSON.stringify(latest.current))
      } catch {}
      // The click that ends a drag comes right after this; later taps must work.
      justDragged.current = true
      setTimeout(() => (justDragged.current = false), 50)
    }
    drag.current = null
  }

  const product = withoutShop(pathname).startsWith("/products/")
  return (
    <a
      ref={ref}
      href={d2hWhatsappLink({ storeSlug: shop })}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat with Direct2Hub ${SHOPS[shop].label} on WhatsApp`}
      title="Chat on WhatsApp. Drag to move."
      draggable={false}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClick={(event) => {
        // Letting go after a drag is not a tap.
        if (justDragged.current) return event.preventDefault()
        const title = product ? document.querySelector("main h1")?.textContent?.trim() : undefined
        event.currentTarget.href = d2hWhatsappLink({ productTitle: title, storeSlug: shop })
      }}
      style={place ? { left: place.x, top: place.y } : undefined}
      className={`fixed z-40 flex size-14 cursor-grab touch-none items-center justify-center rounded-full bg-whatsapp text-white shadow-lg select-none hover:bg-whatsapp-dark focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none active:cursor-grabbing ${
        place ? "" : "right-4 bottom-[calc(var(--bottom-nav-offset)+1rem)] lg:right-6 lg:bottom-6"
      }`}
    >
      <HugeiconsIcon icon={WhatsappIcon} strokeWidth={2} aria-hidden className="size-8" />
    </a>
  )
}
