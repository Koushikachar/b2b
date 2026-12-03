"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PhoneVerify } from "@/components/account/phone-verify"
import { signOut } from "@/lib/auth/actions"
import { isValidUserPhone, normalizeUserPhone } from "@/lib/user-phone"

/**
 * A verified mobile number is required, so this has no close button; Log out
 * is the only way past it. The order action checks the same rule.
 */
export function PhoneRequiredPrompt({ phone }: { phone: string | null }) {
  const [value, setValue] = useState(phone ?? "")
  const number = normalizeUserPhone(value)

  return (
    <Dialog open disablePointerDismissal onOpenChange={() => {}}>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto sm:max-w-md">
        <div>
          <DialogTitle className="text-xl font-extrabold tracking-tight">Add your mobile number</DialogTitle>
          <DialogDescription className="mt-1">
            Verify it once with an SMS code to use your account. We use it for your orders and delivery.
          </DialogDescription>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="required-phone">Mobile number</Label>
          <div className="flex items-center gap-2">
            <span className="flex h-9 items-center rounded-md border border-border bg-muted px-3 text-sm font-medium text-muted-foreground">
              +91
            </span>
            <Input
              id="required-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={16}
              placeholder="98765 43210"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
        </div>
        {isValidUserPhone(value) ? (
          <PhoneVerify key={number} phone={number} />
        ) : (
          <p className="text-xs text-muted-foreground">Enter a 10-digit Indian mobile number to continue.</p>
        )}
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm" className="w-full">
            Log out
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
