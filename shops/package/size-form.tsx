"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { BoxDrawing } from "@/shops/package/box-drawing"

type Unit = "in" | "cm"
const SIDES = [["l", "Length"], ["w", "Width"], ["h", "Height"]] as const

const inOtherUnit = (value: string, to: Unit) => {
  const n = Number(value)
  return n > 0 ? String(Math.round((to === "cm" ? n * 2.54 : n / 2.54) * 100) / 100) : value
}

/** Three measurements, with the item drawn to scale as they are typed. */
export function SizeForm({ initial, initialUnit }: { initial: [string, string, string]; initialUnit: Unit }) {
  const router = useRouter()
  const [sides, setSides] = useState(initial)
  const [unit, setUnit] = useState<Unit>(initialUnit)
  const numbers = sides.map(Number)
  const complete = numbers.every((n) => n > 0)
  const other = unit === "in" ? "cm" : "in"

  function changeUnit(next: Unit) {
    if (next === unit) return
    setUnit(next)
    setSides(sides.map((side) => inOtherUnit(side, next)) as typeof sides)
  }

  return (
    // Works as a plain GET form too; the router only adds the jump to the results.
    <form
      action="/package/find-my-size"
      onSubmit={(event) => {
        event.preventDefault()
        router.push(`/package/find-my-size?l=${sides[0]}&w=${sides[1]}&h=${sides[2]}&unit=${unit}#fits`)
      }}
      className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)] md:gap-8"
    >
      <div className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Measured in</legend>
          <div className="inline-grid grid-cols-2 overflow-hidden rounded-lg border border-border">
            {([["in", "Inches"], ["cm", "Cm"]] as const).map(([value, label]) => (
              <label key={value} className={cn("flex h-11 min-w-24 cursor-pointer items-center justify-center px-4 text-sm font-semibold transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-inset", unit === value ? "bg-brand-navy text-white" : "bg-card hover:bg-brand-50")}>
                <input type="radio" name="unit" value={value} checked={unit === value} onChange={() => changeUnit(value)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-3 gap-3">
          {SIDES.map(([name, label], i) => (
            <Field key={name} className="gap-1.5">
              <FieldLabel htmlFor={name} className="font-semibold">{label}</FieldLabel>
              <div className="relative">
                <Input
                  id={name}
                  name={name}
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  max="500"
                  step="any"
                  required
                  value={sides[i]}
                  onChange={(event) => setSides(sides.map((side, j) => (j === i ? event.target.value : side)) as typeof sides)}
                  className="h-12 pr-9 text-lg font-semibold tabular-nums [appearance:textfield] md:text-lg [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{unit}</span>
              </div>
            </Field>
          ))}
        </div>
        <Button type="submit" size="lg" className="h-12 w-full text-base font-semibold">Find my box size</Button>
      </div>

      <div className="flex flex-col items-center justify-center rounded-xl bg-brand-navy p-4 text-white">
        <p className="self-start text-sm font-semibold">Your item</p>
        <BoxDrawing size={complete ? (numbers as [number, number, number]) : undefined} className="h-36 w-full" />
        <p aria-live="polite" className="text-lg font-bold tabular-nums">
          {complete ? `${sides.join(" × ")} ${unit}` : "Enter length, width and height"}
        </p>
        {complete ? (
          <p className="text-sm text-white/80 tabular-nums">{sides.map((side) => inOtherUnit(side, other)).join(" × ")} {other}</p>
        ) : null}
      </div>
    </form>
  )
}
