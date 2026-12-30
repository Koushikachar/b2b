"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ProductImage } from "@/components/storefront/product-image"
import { firstTimeThisSession, usePopupTurn } from "@/components/storefront/use-popup-turn"
import { keepInterest } from "@/components/storefront/save-pending-interest"
import { LOGIN_PATH } from "@/lib/auth/paths"
import { saveShopInterest } from "@/lib/buyer/shop-actions"
import type { ShopSlug } from "@/shops/shared/slugs"

const OTHER = "other"
const DELAY_MS = 2000
/** Never in the way of signing in, paying or looking up an order. */
const QUIET_PAGES = /^\/(auth|cart|checkout|orders|account)(\/|$)/

export type InterestChoice = { value: string; label: string; href: string; image?: string | null }

/**
 * "Which products do you sell most?" Shown on every visit until the visitor
 * answers; "Maybe later" asks again next time. A guest chooses, then signs in to submit it. Core and Select each ask about their own products.
 */
export function InterestPrompt({ shop, options: offered, signedIn }: { shop: ShopSlug; options: InterestChoice[]; signedIn: boolean }) {
  // Saving empties the offered list (it is asked no more); the thank-you still needs it.
  const [options] = useState(offered)
  const router = useRouter()
  const pathname = usePathname() ?? "/"
  const quiet = QUIET_PAGES.test(pathname)
  const [open, setOpen] = useState(false)
  const [choices, setChoices] = useState<string[]>([])
  const [other, setOther] = useState("")
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()
  const chosen = options.filter((option) => choices.includes(option.value))

  usePopupTurn(DELAY_MS, () => {
    const ask = firstTimeThisSession(`d2h:sells-asked:${shop}`)
    setOpen(ask)
    return ask
  }, !quiet)

  function save() {
    // A guest signs in first; SavePendingInterest saves the choice when they are back.
    if (!signedIn) {
      keepInterest({ shop, choices, other })
      setOpen(false)
      router.push(`${LOGIN_PATH}?next=${encodeURIComponent(pathname)}`)
      return
    }
    startTransition(async () => {
      const result = await saveShopInterest({ shop, choices, other }).catch(() => ({
        ok: false,
        message: "Could not save. Check your connection and try again.",
      }))
      if (!result.ok) return setError(result.message)
      setSaved(true)
      // "Recommended for you" on this page follows the answer.
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className={saved ? "gap-4 sm:max-w-md" : "gap-4 sm:max-w-2xl"}>
        {saved ? (
          <>
            <div>
              <DialogTitle className="text-xl font-extrabold tracking-tight">Thank you</DialogTitle>
              <DialogDescription className="mt-1">
                {chosen.length > 0 ? `We will show you these first: ${chosen.map((option) => option.label).join(", ")}.` : "We will use this to choose what we stock next."}
              </DialogDescription>
            </div>
            <div className="flex flex-col gap-2">
              {chosen.slice(0, 3).map((option) => (
                <Button key={option.value} render={<Link href={option.href} onClick={() => setOpen(false)} />} nativeButton={false} variant={chosen.length === 1 ? "default" : "outline"} size="lg" className="h-11 font-bold">
                  See {option.label}
                </Button>
              ))}
              <Button variant={chosen.length > 0 ? "ghost" : "default"} className="h-11" onClick={() => setOpen(false)}>
                Keep browsing
              </Button>
            </div>
          </>
        ) : (
          <form
            className="flex max-h-[calc(100dvh-6rem)] flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            <div>
              <DialogTitle className="text-xl font-extrabold tracking-tight">
                Which products do you sell most?
              </DialogTitle>
              <DialogDescription className="mt-1">{signedIn ? "Pick one or more and we will recommend products for you." : "Pick one or more, then log in with your mobile number. We will recommend products for you."}</DialogDescription>
            </div>
            <div role="group" aria-label="Your main categories" className="-mx-1 grid min-h-0 flex-1 auto-rows-max grid-cols-2 content-start gap-2.5 overflow-y-auto overscroll-contain p-1 sm:grid-cols-4">
              {[...options, { value: OTHER, label: "Something else", image: null }].map((option) => (
                <label
                  key={option.value}
                  className="press relative flex cursor-pointer flex-col overflow-hidden rounded-lg border border-border bg-card text-sm font-medium has-data-checked:border-primary has-data-checked:bg-brand-50 has-data-checked:ring-1 has-data-checked:ring-primary"
                >
                  <span className="relative flex aspect-[4/3] items-center justify-center bg-brand-50 sm:aspect-square">
                    {option.image ? (
                      <ProductImage fit="cover" src={option.image} alt="" sizes="(min-width: 640px) 140px, 45vw" />
                    ) : (
                      <span aria-hidden className="text-2xl font-bold text-brand-700">{option.value === OTHER ? "+" : option.label.charAt(0)}</span>
                    )}
                  </span>
                  <Checkbox
                    className="absolute top-2 left-2 bg-card"
                    checked={choices.includes(option.value)}
                    onCheckedChange={(checked) => {
                      setChoices((now) => (checked ? [...now, option.value] : now.filter((value) => value !== option.value)))
                      setError("")
                    }}
                  />
                  <span className="px-2 py-2 text-center leading-tight">{option.label}</span>
                </label>
              ))}
            </div>
            {choices.includes(OTHER) ? (
              <Input
                value={other}
                onChange={(event) => setOther(event.target.value)}
                maxLength={80}
                placeholder="Tell us what (optional)"
                aria-label="What do you sell or use"
                className="h-11"
              />
            ) : null}
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            <div className="flex flex-col gap-2">
              <Button type="submit" size="lg" className="h-11 text-base font-bold" disabled={choices.length === 0 || pending}>
                {pending ? "Saving…" : signedIn ? "Show me products" : "Log in and show me products"}
              </Button>
              <Button type="button" variant="ghost" className="h-11" onClick={() => setOpen(false)}>
                Maybe later
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
