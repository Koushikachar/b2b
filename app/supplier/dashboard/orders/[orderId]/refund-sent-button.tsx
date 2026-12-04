"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { markRefundSent } from "@/lib/supplier/order-edit-actions"

/** "I sent the refund" for money owed back after the products changed. */
export function RefundSentButton({ orderId }: { orderId: string }) {
  const router = useRouter()
  const [message, setMessage] = useState("")
  const [pending, startTransition] = useTransition()
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await markRefundSent(orderId).catch(() => ({
              ok: false as const,
              message: "Check your connection and try again.",
            }))
            if (!result.ok) {
              setMessage(result.message)
              return
            }
            toast.add({ type: "success", title: "Refund marked as sent." })
            router.refresh()
          })
        }
      >
        {pending ? <Spinner className="size-4" /> : null}
        I sent the refund
      </Button>
      {message ? (
        <p role="alert" className="text-xs text-destructive">
          {message}
        </p>
      ) : null}
    </div>
  )
}
