"use client"

import { useActionState, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toast"
import { saveMyDetails, type AccountFormState } from "@/lib/buyer/account-actions"

const initial: AccountFormState = { ok: false, message: "" }

/**
 * Name (required) and, for accounts made with a mobile number, an email. The
 * email is optional: it only counts once its confirmation link is opened, so
 * requiring it would lock people out whenever that email is late.
 */
export function DetailsPrompt({ suggestedName, askEmail }: { suggestedName: string; askEmail: boolean }) {
  const router = useRouter()
  const [done, setDone] = useState(false)
  const [state, action, pending] = useActionState(async (prev: AccountFormState, form: FormData) => {
    let result: AccountFormState
    try {
      result = await saveMyDetails(prev, form)
    } catch {
      return { ok: false, message: "Could not save. Check your connection and try again." }
    }
    if (result.ok) {
      if (result.message) toast.add({ type: "success", title: result.message })
      setDone(true) // close now; a slow refresh must not keep it open
      router.refresh()
    }
    return result
  }, initial)

  return (
    <Dialog open={!done} disablePointerDismissal onOpenChange={() => {}}>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto sm:max-w-md">
        <div>
          <DialogTitle className="text-xl font-extrabold tracking-tight">
            {askEmail ? "Your name and email" : "What's your name?"}
          </DialogTitle>
          <DialogDescription className="mt-1">We use this for your orders and bills. We only ask once.</DialogDescription>
        </div>
        <form action={action} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="details-name">Full name</Label>
            <Input
              id="details-name"
              name="fullName"
              autoComplete="name"
              required
              minLength={2}
              maxLength={80}
              defaultValue={suggestedName}
            />
          </div>
          {askEmail ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="details-email">Email (optional)</Label>
              <Input id="details-email" name="email" type="email" autoComplete="email" placeholder="you@business.com" />
              <p className="text-xs text-muted-foreground">We&apos;ll send a link to confirm it.</p>
            </div>
          ) : null}
          {!state.ok && state.message ? (
            <p role="alert" className="text-sm text-destructive">
              {state.message}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="h-11 text-base font-bold" disabled={pending}>
            {pending ? "Saving…" : "Continue"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
