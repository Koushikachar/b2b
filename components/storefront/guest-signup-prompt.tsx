"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { Wallet01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { firstTimeThisSession, usePopupTurn } from "@/components/storefront/use-popup-turn"
import { LOGIN_PATH } from "@/lib/auth/paths"
import { guestLookIsOver } from "@/lib/guest-look"

const SEEN_KEY = "d2h:guest-signup-seen"
const DELAY_MS = 7000

/**
 * Signed-out visitors only (owner, 2026-12-10): a few seconds in, invite them
 * to sign up or log in for the ₹100 wallet welcome bonus. Once per browser
 * session; waits if another popup is open or they are typing. After a few
 * products (lib/guest-look.ts) it stays until they sign in.
 */
export function GuestSignupPrompt() {
  const pathname = usePathname() ?? "/"
  const [open, setOpen] = useState(false)
  const [over, setOver] = useState(false)

  useEffect(() => {
    // After the page has painted: the product they opened shows behind it.
    const timer = setTimeout(() => setOver(guestLookIsOver(pathname)), 600)
    return () => clearTimeout(timer)
  }, [pathname])

  usePopupTurn(DELAY_MS, () => {
    if (over) return false
    const first = firstTimeThisSession(SEEN_KEY)
    setOpen(first)
    return first
  })

  const loginHref = `${LOGIN_PATH}?next=${encodeURIComponent(pathname)}`

  return (
    <Dialog open={open || over} onOpenChange={setOpen}>
      <DialogContent showCloseButton={!over} className="max-w-sm text-center sm:max-w-sm">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <HugeiconsIcon icon={Wallet01Icon} strokeWidth={2} className="size-7" />
        </span>
        <DialogTitle className="text-xl font-bold tracking-tight">{over ? "Sign in to see more products" : "Get ₹100 in your wallet"}</DialogTitle>
        <DialogDescription>
          {over ? "Create a free account with your mobile number to keep looking. You also" : "Create a free Direct2Hub account and"} get ₹100 in your Direct2Hub wallet to use on your Core or Select order.
          {over ? null : " Already have one? Log in to order."}
        </DialogDescription>
        <div className="mt-2 flex flex-col gap-2">
          <Button render={<Link href={loginHref} onClick={() => setOpen(false)} />} nativeButton={false} size="lg">
            Create account or log in
          </Button>
          {over ? null : (
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Maybe later
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
