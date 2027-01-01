"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { ShoppingCart01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { firstTimeThisSession } from "@/components/storefront/use-popup-turn"
import { mergeGuestCart } from "@/lib/buyer/cart-actions"
import { onGuestAdd } from "@/lib/cart-count-event"
import { GUEST_CART_HOURS, GUEST_CART_LOGIN } from "@/lib/guest-cart"

/** A guest added something: says once per visit how to keep the cart, then with a short message. */
export function GuestCartPrompt() {
  const [open, setOpen] = useState(false)
  useEffect(
    () =>
      onGuestAdd(() => {
        if (firstTimeThisSession("d2h:guest-cart-told")) setOpen(true)
        else toast.add({ type: "success", title: "Added to cart", description: `Log in to keep it. We clear it after ${GUEST_CART_HOURS} hours.` })
      }),
    [],
  )

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="gap-4 sm:max-w-sm">
        <div className="flex items-start gap-3 pr-6">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
            <HugeiconsIcon icon={ShoppingCart01Icon} strokeWidth={2} aria-hidden className="size-5" />
          </span>
          <div>
            <DialogTitle className="text-lg leading-tight font-bold tracking-tight">Added to your cart</DialogTitle>
            <DialogDescription className="mt-1">
              You are not logged in, so your cart is only on this device and is cleared after {GUEST_CART_HOURS} hours. Log in with your mobile number to keep it and order.
            </DialogDescription>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Button nativeButton={false} size="lg" className="h-11 font-bold" render={<Link href={GUEST_CART_LOGIN} onClick={() => setOpen(false)} />}>
            Log in and keep my cart
          </Button>
          <Button variant="ghost" className="h-11" onClick={() => setOpen(false)}>Keep shopping</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Just logged in with a guest cart: moves it into the account, once. */
export function SaveGuestCart() {
  const router = useRouter()
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void mergeGuestCart()
      .then(({ added, skipped }) => {
        if (added > 0) toast.add({ type: "success", title: "Your cart is saved", description: `${added} ${added === 1 ? "product is" : "products are"} now in your account.` })
        if (skipped > 0) toast.add({ type: "error", title: `${skipped} ${skipped === 1 ? "product" : "products"} could not be added`, description: "Sold out or no longer available." })
        router.refresh()
      })
      .catch(() => {
        // Still in the browser: tried again on the next page.
        started.current = false
      })
  }, [router])
  return null
}
