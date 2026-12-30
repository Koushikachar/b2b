"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { confirmCreditPurchase, startCreditPurchase } from "@/lib/buyer/credit-actions"
import { formatRupees } from "@/lib/format"
import { cn } from "@/lib/utils"
import { CREDIT_PACKS, MAX_RECHARGE, MIN_RECHARGE, isRechargeAmount } from "@/shops/dropship/packs"

type Paid = { razorpay_payment_id: string; razorpay_signature: string }
type Checkout = new (options: object) => { open: () => void }

/** Razorpay's payment window, loaded only when someone buys. */
function loadCheckout(): Promise<Checkout> {
  const ready = () => (window as unknown as { Razorpay?: Checkout }).Razorpay
  const loaded = ready()
  if (loaded) return Promise.resolve(loaded)
  return new Promise((resolve, reject) => {
    const script = document.createElement("script")
    script.src = "https://checkout.razorpay.com/v1/checkout.js"
    script.onload = () => {
      const checkout = ready()
      if (checkout) resolve(checkout)
      else reject(new Error("Razorpay did not load"))
    }
    script.onerror = () => {
      script.remove()
      reject(new Error("Razorpay did not load"))
    }
    document.body.append(script)
  })
}

export function BuyCredits() {
  const router = useRouter()
  const [typed, setTyped] = useState(String(CREDIT_PACKS[1]))
  const amount = typed.trim() === "" ? NaN : Number(typed)
  const valid = isRechargeAmount(amount)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; message: string } | null>(null)

  async function buy() {
    setBusy(true)
    setNote(null)
    try {
      // The window first: no payment is started when it cannot open.
      const Razorpay = await loadCheckout()
      const started = await startCreditPurchase(amount)
      if (!started.ok) {
        setNote(started)
        setBusy(false)
        return
      }
      new Razorpay({
        key: started.key,
        order_id: started.orderId,
        amount: started.amount * 100,
        currency: "INR",
        name: "Direct2Hub",
        description: `${started.amount.toLocaleString("en-IN")} Dropship credits`,
        prefill: { name: started.name, email: started.email, contact: started.phone },
        handler: async (paid: Paid) => {
          const result = await confirmCreditPurchase({
            orderId: started.orderId,
            paymentId: paid.razorpay_payment_id,
            signature: paid.razorpay_signature,
          }).catch(() => ({ ok: false, message: "We are checking your payment. Your credits appear here in a few minutes." }))
          setNote(result)
          setBusy(false)
          router.refresh()
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open()
    } catch {
      setNote({ ok: false, message: "The payment window did not open. Check your internet and try again." })
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Quick amounts" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {CREDIT_PACKS.map((size) => (
          <button
            key={size}
            type="button"
            aria-pressed={size === amount}
            onClick={() => setTyped(String(size))}
            className={cn(
              "press rounded-lg border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              size === amount ? "border-primary bg-brand-50" : "border-border bg-card hover:border-primary/50",
            )}
          >
            <span className="block text-lg font-bold tabular-nums">{size.toLocaleString("en-IN")} credits</span>
            <span className="text-sm text-muted-foreground tabular-nums">{formatRupees(size)}</span>
          </button>
        ))}
      </div>
      <Field className="sm:max-w-xs">
        <FieldLabel htmlFor="recharge">Or another amount</FieldLabel>
        <Input
          id="recharge"
          type="number"
          inputMode="numeric"
          min={MIN_RECHARGE}
          max={MAX_RECHARGE}
          step={1}
          value={typed}
          aria-invalid={!valid}
          aria-describedby="recharge-limits"
          onChange={(event) => setTyped(event.target.value)}
        />
        <FieldDescription id="recharge-limits">
          From {formatRupees(MIN_RECHARGE)} to {formatRupees(MAX_RECHARGE)} in one recharge.
        </FieldDescription>
      </Field>
      {note ? (
        <Alert variant={note.ok ? "default" : "destructive"}>
          <AlertDescription>{note.message}</AlertDescription>
        </Alert>
      ) : null}
      <Button size="lg" className="w-full sm:w-fit" disabled={busy || !valid} onClick={buy}>
        {busy ? <Spinner /> : null}
        {valid ? `Pay ${formatRupees(amount)}` : "Pay"}
      </Button>
    </div>
  )
}
