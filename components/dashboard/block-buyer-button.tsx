"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { setBuyerBlock } from "@/lib/supplier/block-actions"

/** Suspend, ban or allow again one buyer (Direct2Hub's owner only). */
export function BlockBuyerButton({
  buyerId,
  name,
  blocked,
  banned = false,
}: {
  buyerId: string
  name: string
  blocked: boolean
  /** Blocked without an end date. */
  banned?: boolean
}) {
  const undo = banned ? "Unban" : "Unsuspend"
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [days, setDays] = useState("7")
  const [reason, setReason] = useState("")
  const [message, setMessage] = useState("")
  const [pending, startTransition] = useTransition()

  const save = () =>
    startTransition(async () => {
      const result = await setBuyerBlock({
        buyerId,
        days: blocked ? 0 : (Number(days) as 7 | 30 | -1),
        reason,
      })
      if (!result.ok) {
        setMessage(result.message)
        return
      }
      toast.add({ type: "success", title: result.message })
      setOpen(false)
      setMessage("")
      setReason("")
      router.refresh()
    })

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {blocked ? undo : "Suspend"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-4 sm:max-w-md">
          <div>
            <DialogTitle>{blocked ? `${undo} ${name}?` : `Suspend or ban ${name}?`}</DialogTitle>
            <DialogDescription className="mt-1">
              {blocked
                ? "They can log in and order again."
                : "They are logged out everywhere and can't log in or order. Nothing is deleted, and you can undo it."}
            </DialogDescription>
          </div>
          {blocked ? null : (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`block-days-${buyerId}`}>How long</Label>
                <NativeSelect id={`block-days-${buyerId}`} value={days} onChange={(e) => setDays(e.target.value)}>
                  <NativeSelectOption value="7">Suspend for 7 days</NativeSelectOption>
                  <NativeSelectOption value="30">Suspend for 30 days</NativeSelectOption>
                  <NativeSelectOption value="-1">Ban until I allow again</NativeSelectOption>
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`block-reason-${buyerId}`}>Reason (only you can see it)</Label>
                <Textarea
                  id={`block-reason-${buyerId}`}
                  value={reason}
                  maxLength={300}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="For example: fake orders"
                />
              </div>
            </>
          )}
          {message ? (
            <p role="alert" className="text-sm text-destructive">
              {message}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={blocked ? "default" : "destructive"}
              onClick={save}
              disabled={pending || (!blocked && reason.trim().length < 3)}
            >
              {pending ? <Spinner className="size-4" /> : null}
              {blocked ? undo : days === "-1" ? "Ban account" : "Suspend account"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
