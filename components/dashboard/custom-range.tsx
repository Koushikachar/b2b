"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Spinner } from "@/components/ui/spinner"
import { istDay } from "@/lib/format"
import { customDays, rangeLabel, type DashboardRange } from "@/lib/supplier/analytics"

/** From one date to another, both included; the chosen dates travel in the same `?range=` as the presets. */
export function CustomRange({ range, base, keep }: { range: DashboardRange; base: string; keep: Record<string, string> }) {
  const router = useRouter()
  const chosen = customDays(range)
  const [open, setOpen] = useState(false)
  const [loading, startLoading] = useTransition()
  const today = istDay()
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button size="sm" variant={chosen ? "default" : "outline"} />}>
        {loading ? <Spinner /> : <HugeiconsIcon icon={Calendar03Icon} strokeWidth={2} aria-hidden />}
        {chosen ? rangeLabel(range) : "Custom dates"}
      </PopoverTrigger>
      <PopoverContent align="start">
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const [from, to] = [String(form.get("from")), String(form.get("to"))].sort()
            startLoading(() => router.push(`${base}?${new URLSearchParams({ ...keep, range: `${from}..${to}` })}`))
            setOpen(false)
          }}
        >
          <Field>
            <FieldLabel htmlFor="range-from">From</FieldLabel>
            <Input id="range-from" name="from" type="date" required max={today} defaultValue={chosen?.[0]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="range-to">To</FieldLabel>
            <Input id="range-to" name="to" type="date" required max={today} defaultValue={chosen?.[1] ?? today} />
          </Field>
          <Button type="submit">Show these dates</Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
