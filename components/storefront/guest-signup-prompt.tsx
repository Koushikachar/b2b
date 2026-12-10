"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { Wallet01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { LOGIN_PATH } from "@/lib/auth/paths"

const SEEN_KEY = "d2h:guest-signup-seen"
const DELAY_MS = 7000

/**
 * Signed-out visitors only (owner, 2026-12-10): a few seconds in, invite them
 * to sign up or log in for the ₹100 wallet welcome bonus. Once per browser
 * session; waits if another popup is open or they are typing.
 */
export function GuestSignupPrompt() {
  const pathname = usePathname() ?? "/"
  const [open, setOpen] = useState(false)

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SEEN_KEY)) return
    } catch {
      // Storage blocked (private mode): still show it once for this page view.
    }
    const timer = setTimeout(() => {
      if (document.activeElement?.matches("input, textarea, [contenteditable]")) return
      if (document.querySelector('[role="dialog"]')) return
      setOpen(true)
      try {
        sessionStorage.setItem(SEEN_KEY, "1")
      } catch {}
    }, DELAY_MS)
    return () => clearTimeout(timer)
  }, [])

  const loginHref = `${LOGIN_PATH}?next=${encodeURIComponent(pathname)}`

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-sm text-center sm:max-w-sm">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <HugeiconsIcon icon={Wallet01Icon} strokeWidth={2} className="size-7" />
        </span>
        <DialogTitle className="text-xl font-bold tracking-tight">Get ₹100 in your wallet</DialogTitle>
        <DialogDescription>
          Create a free Direct2Hub account and get ₹100 in your Direct2Hub wallet to use on your order.
          Already have one? Log in to order.
        </DialogDescription>
        <div className="mt-2 flex flex-col gap-2">
          <Button render={<Link href={loginHref} onClick={() => setOpen(false)} />} nativeButton={false} size="lg">
            Create account or log in
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Maybe later
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
