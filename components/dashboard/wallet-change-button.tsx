"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { formatRupees } from "@/lib/format"
import { WALLET_MAX_CHANGE } from "@/lib/supplier/platform"
import { adjustBuyerWallet } from "@/lib/supplier/wallet-actions"

/** Add money to, or remove it from, one buyer's wallet or Dropship credits (Direct2Hub's owner only). */
export function WalletChangeButton({
  buyerId,
  name,
  direction,
  balance,
  account,
}: {
  buyerId: string
  name: string
  direction: "credit" | "debit"
  balance: number
  account: "wallet" | "credits"
}) {
  const adding = direction === "credit"
  const max = adding ? WALLET_MAX_CHANGE : Math.min(WALLET_MAX_CHANGE, balance)
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [reason, setReason] = useState("")
  const [message, setMessage] = useState("")
  // One id per opened dialog: pressing twice or retrying changes the wallet once.
  const [requestId, setRequestId] = useState("")
  const [pending, startTransition] = useTransition()

  const value = Number(amount)
  const valid = /^\d+(\.\d{1,2})?$/.test(amount.trim()) && value > 0 && value <= max && reason.trim().length >= 3

  const start = () => {
    setRequestId(crypto.randomUUID())
    setAmount("")
    setReason("")
    setMessage("")
    setOpen(true)
  }

  const save = () =>
    startTransition(async () => {
      let result
      try {
        result = await adjustBuyerWallet({ buyerId, requestId, direction, amount: value, reason, account })
      } catch {
        result = { ok: false, message: "Could not save. Check your connection and try again." }
      }
      if (!result.ok) {
        setMessage(result.message)
        return
      }
      toast.add({ type: "success", title: result.message })
      setOpen(false)
      router.refresh()
    })

  return (
    <>
      <Button
        type="button"
        variant={adding ? "default" : "outline"}
        size="sm"
        onClick={start}
        disabled={!adding && balance <= 0}
      >
        {adding ? "Add money" : "Remove money"}
      </Button>
      <Dialog open={open} onOpenChange={(next) => (pending ? undefined : setOpen(next))}>
        <DialogContent className="gap-4 sm:max-w-md">
          <div>
            <DialogTitle>
              {adding ? "Add money to" : "Remove money from"} {name}
            </DialogTitle>
            <DialogDescription className="mt-1">
              Balance now: {formatRupees(balance)}. The customer sees the amount and your reason.
            </DialogDescription>
          </div>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (valid && !pending) save()
            }}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${account}-amount-${direction}`}>Amount (₹)</Label>
              <Input
                id={`${account}-amount-${direction}`}
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`Up to ${formatRupees(max)}`}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${account}-reason-${direction}`}>Reason</Label>
              <Textarea
                id={`${account}-reason-${direction}`}
                value={reason}
                maxLength={200}
                onChange={(e) => setReason(e.target.value)}
                placeholder={adding ? "For example: refund for a missing item" : "For example: added by mistake"}
              />
            </div>
            {valid ? (
              <p className="rounded-md bg-muted px-3 py-2 text-sm">
                New balance:{" "}
                <span className="font-semibold tabular-nums">
                  {formatRupees(adding ? balance + value : balance - value)}
                </span>
              </p>
            ) : null}
            {message ? (
              <p role="alert" className="text-sm text-destructive">
                {message}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" variant={adding ? "default" : "destructive"} disabled={pending || !valid}>
                {pending ? <Spinner className="size-4" /> : null}
                {adding ? "Add" : "Remove"} {valid ? formatRupees(value) : "money"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
