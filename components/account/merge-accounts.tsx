"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { Turnstile, TURNSTILE_ON } from "@/components/auth/turnstile"
import { confirmMerge, sendMergeCode, type MergeTarget } from "@/lib/auth/merge-actions"

/** The email / number already has an account: prove it with a code, then join the two. */
export function MergeAccounts({ target }: { target: MergeTarget }) {
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState("")
  const [message, setMessage] = useState("")
  const [captcha, setCaptcha] = useState("")
  const [tries, setTries] = useState(0)
  const [pending, startTransition] = useTransition()
  const label = target.kind === "phone" ? "mobile number" : "email"

  const send = () =>
    startTransition(async () => {
      const result = await sendMergeCode(target, captcha)
      setTries((n) => n + 1)
      setMessage(result.ok ? "" : result.message)
      if (result.ok) {
        setSent(true)
        setCode("")
      }
    })

  const confirm = () =>
    startTransition(async () => {
      const result = await confirmMerge(target, code)
      if (!result.ok) {
        setMessage(result.message)
        return
      }
      // Full load: the signed-in account may have changed.
      window.location.replace("/account")
    })

  return (
    <div className="mt-3 flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
      <p className="text-sm">
        <span className="font-semibold">This {label} already has its own account. Join them into one?</span>{" "}
        Your older account stays. Orders from both are kept together, with one ₹100 welcome bonus. This can&apos;t be undone.
      </p>
      <Turnstile onToken={setCaptcha} resetKey={tries} />
      {sent ? (
        <>
          <InputOTP maxLength={6} value={code} onChange={setCode} aria-label={`Code sent to your ${label}`}>
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot key={i} index={i} />
              ))}
            </InputOTPGroup>
          </InputOTP>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={confirm} disabled={pending || code.length !== 6}>
              {pending ? <Spinner className="size-4" /> : null}
              Join accounts
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={send} disabled={pending || (TURNSTILE_ON && !captcha)}>
              Send a new code
            </Button>
          </div>
        </>
      ) : (
        <Button type="button" size="sm" className="self-start" onClick={send} disabled={pending || (TURNSTILE_ON && !captcha)}>
          {pending ? <Spinner className="size-4" /> : null}
          Send code to join
        </Button>
      )}
      {message ? (
        <p role="alert" className="text-xs text-destructive">
          {message}
        </p>
      ) : null}
    </div>
  )
}
