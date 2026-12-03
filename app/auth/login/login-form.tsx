"use client";

import { useActionState, useState } from "react";
import { Turnstile, TURNSTILE_ON } from "@/components/auth/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthActionState } from "@/lib/auth/actions";
import { requestPhoneLogin } from "@/lib/auth/phone-actions";

const initialState: AuthActionState = { ok: false, message: "" };

export function PhoneLoginForm({ next }: { next: string }) {
  const [captcha, setCaptcha] = useState("");
  const [state, action, pending] = useActionState(requestPhoneLogin, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="phone">Mobile number</Label>
        <div className="flex items-center gap-2">
          <span className="flex h-9 items-center rounded-md border border-border bg-muted px-3 text-sm font-medium text-muted-foreground">
            +91
          </span>
          <Input
            id="phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={16}
            required
            placeholder="98765 43210"
          />
        </div>
      </div>
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="captcha" value={captcha} />
      <Turnstile onToken={setCaptcha} resetKey={state} />
      {state.message ? (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" disabled={pending || (TURNSTILE_ON && !captcha)}>
        {pending ? "Sending…" : "Send code by SMS"}
      </Button>
    </form>
  );
}
