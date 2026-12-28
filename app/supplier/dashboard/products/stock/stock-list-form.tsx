"use client";

import { useActionState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Upload01Icon } from "@hugeicons/core-free-icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { uploadStockList } from "@/lib/supplier/stock-list-actions";

export function StockListForm() {
  const [state, action, pending] = useActionState(uploadStockList, { ok: false, message: "" });
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="stock-file">Stock list (Excel)</FieldLabel>
        <Input id="stock-file" name="file" type="file" accept=".xlsx" required />
        <FieldDescription>Needs the columns “Item Name” and “Current Stock”, as in the partner&apos;s export.</FieldDescription>
      </Field>
      <div role="status" aria-live="polite">
        {state.message ? (
          <Alert variant={state.ok ? "default" : "destructive"}>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}
      </div>
      <Button type="submit" disabled={pending} className="self-start">
        <HugeiconsIcon icon={Upload01Icon} strokeWidth={2} />
        {pending ? "Updating stock…" : "Update stock"}
      </Button>
    </form>
  );
}
