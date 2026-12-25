"use client"

import { useState, type ReactNode } from "react"
import Image from "next/image"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { CheckmarkCircle02Icon, WhatsappIcon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { CUSTOM_BOX_STYLES, customBoxProblem, customBoxText, inInches, type CustomBox } from "@/shops/package/custom-box"
import { d2hWhatsappLink } from "@/lib/orders/whatsapp-link"
import { cn } from "@/lib/utils"
import { BoxDrawing } from "@/shops/package/box-drawing"

const SIDES = ["Biggest", "Middle", "Smallest"] as const

function Choice<T extends string>({ legend, name, value, options, onChange, disabled, note }: {
  legend: string
  name: string
  value: T
  options: readonly T[]
  onChange: (value: T) => void
  /** An option that cannot be picked with the other choices. */
  disabled?: T
  note?: ReactNode
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((option) => (
          <label
            key={option}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
              value === option ? "border-primary bg-brand-100 font-semibold ring-1 ring-primary" : "border-border bg-card hover:border-primary",
              disabled === option && "cursor-not-allowed border-dashed bg-muted text-muted-foreground hover:border-border",
            )}
          >
            <input type="radio" name={name} value={option} checked={value === option} disabled={disabled === option} onChange={() => onChange(option)} className="sr-only" />
            {option}
          </label>
        ))}
      </div>
      {note ? <p className="mt-1.5 text-sm text-foreground/75">{note}</p> : null}
    </fieldset>
  )
}

/** Size, quantity and material of a made-to-order box; sent to the Package team, who reply with the price. */
export function CustomBoxForm() {
  const [box, setBox] = useState<CustomBox>({ sides: ["", "", ""], unit: "inch", quantity: "", ply: "3-ply", colour: "Brown", printed: "No", style: "mailer", pincode: "" })
  const [asked, setAsked] = useState(false)
  const set = <K extends keyof CustomBox>(key: K, value: CustomBox[K]) => setBox((now) => ({ ...now, [key]: value }))
  const problem = customBoxProblem(box)
  const sides = box.sides.map(Number)
  const complete = sides.every((side) => side > 0)
  const style = CUSTOM_BOX_STYLES.find((s) => s.id === box.style) ?? CUSTOM_BOX_STYLES[0]
  const findHref = complete
    ? `/package/find-my-size?l=${inInches(sides[0], box.unit)}&w=${inInches(sides[1], box.unit)}&h=${inInches(sides[2], box.unit)}&unit=in#fits`
    : "/package/find-my-size"

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:gap-8">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          setAsked(true)
          if (!problem) window.open(d2hWhatsappLink({ productTitle: customBoxText(box), storeSlug: "ecom-package" }), "_blank", "noopener")
        }}
        className="flex flex-col gap-6 rounded-2xl border border-brand-200 bg-card p-4 sm:p-6"
      >
        <fieldset>
          <legend className="text-sm font-semibold">Size</legend>
          <p className="mb-2 text-sm text-foreground/75">Enter the 3 sides, biggest to smallest.</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(3,minmax(0,1fr))_112px]">
            {SIDES.map((label, i) => (
              <Field key={label} className="gap-1">
                <FieldLabel htmlFor={`side-${i}`} className="text-sm">{label}</FieldLabel>
                <Input
                  id={`side-${i}`}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={box.sides[i]}
                  onChange={(event) => set("sides", box.sides.map((side, j) => (j === i ? event.target.value : side)) as CustomBox["sides"])}
                  className="h-12 text-lg font-semibold tabular-nums md:text-lg"
                />
              </Field>
            ))}
            <Field className="col-span-3 gap-1 sm:col-span-1">
              <FieldLabel htmlFor="unit" className="text-sm">Unit</FieldLabel>
              <NativeSelect id="unit" value={box.unit} onChange={(event) => set("unit", event.target.value as CustomBox["unit"])} className="w-full [&_select]:h-12 [&_select]:text-base">
                {(["inch", "cm", "mm"] as const).map((unit) => <NativeSelectOption key={unit} value={unit}>{unit}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
          </div>
        </fieldset>

        <Field className="gap-1">
          <FieldLabel htmlFor="quantity" className="text-sm font-semibold">Quantity</FieldLabel>
          <Input id="quantity" inputMode="numeric" placeholder="For example 500" value={box.quantity} onChange={(event) => set("quantity", event.target.value.replace(/\D/g, "").slice(0, 7))} className="h-12 text-lg font-semibold tabular-nums md:text-lg" />
          <p className="text-sm text-foreground/75">Custom sizes start at 100 boxes.</p>
        </Field>

        <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
          <Choice legend="Ply" name="ply" value={box.ply} options={["3-ply", "5-ply"]} onChange={(value) => set("ply", value)} />
          <Choice legend="Colour" name="colour" value={box.colour} options={["Brown", "White"]}
            onChange={(value) => setBox((now) => ({ ...now, colour: value, printed: value === "Brown" ? "No" : now.printed }))} />
        </div>
        <Choice legend="Printed with your logo" name="printed" value={box.printed} options={["No", "Yes"]} onChange={(value) => set("printed", value)}
          disabled={box.colour === "Brown" ? "Yes" : undefined} note="Printing is available on white boxes only." />

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Box style</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CUSTOM_BOX_STYLES.map((option) => (
              <label key={option.id} className={cn("flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring", box.style === option.id ? "border-primary ring-2 ring-primary" : "border-border hover:border-primary")}>
                <input type="radio" name="style" value={option.id} checked={box.style === option.id} onChange={() => set("style", option.id)} className="sr-only" />
                <Image src={`/stores/package/style-${option.id}.webp`} alt="" width={1000} height={1000} sizes="(min-width: 1024px) 220px, 45vw" className="aspect-square w-full object-contain" />
                <span className="px-2 pt-1 text-center text-sm font-semibold">{option.name}</span>
                <span className="px-2 pb-3 text-center text-xs text-foreground/75">{option.use}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <Field className="gap-1">
          <FieldLabel htmlFor="pincode" className="text-sm font-semibold">Delivery pincode (optional)</FieldLabel>
          <Input id="pincode" inputMode="numeric" autoComplete="postal-code" value={box.pincode} onChange={(event) => set("pincode", event.target.value.replace(/\D/g, "").slice(0, 6))} className="h-12 text-base tabular-nums" />
        </Field>

        <div>
          {asked && problem ? <p role="alert" className="mb-2 text-sm font-medium text-destructive">{problem}</p> : null}
          <Button type="submit" size="lg" className="h-12 w-full text-base font-semibold">
            <HugeiconsIcon icon={WhatsappIcon} strokeWidth={2} aria-hidden className="size-5" />
            Get my price on WhatsApp
          </Button>
          <p className="mt-2 text-sm text-foreground/75">Your message is written for you. Our team replies with the price, including GST.</p>
        </div>
      </form>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
        <div className="flex flex-col items-center rounded-2xl bg-brand-navy p-5 text-white">
          <p className="self-start text-sm font-semibold">Your box</p>
          <BoxDrawing size={complete ? (sides as [number, number, number]) : undefined} className="h-44 w-full" />
          <p aria-live="polite" className="text-xl font-bold tabular-nums">{complete ? `${box.sides.join(" × ")} ${box.unit}` : "Enter your 3 sides"}</p>
          <p className="mt-1 text-center text-sm text-white/85">
            {style.name}, {box.ply}, {box.colour.toLowerCase()}{box.printed === "Yes" ? ", printed" : ""}{box.quantity ? `, ${Number(box.quantity).toLocaleString("en-IN")} boxes` : ""}
          </p>
        </div>
        <div className="rounded-2xl border border-brand-200 bg-card p-5">
          <h2 className="text-lg font-bold tracking-tight">Made to order in the factory</h2>
          <ul className="mt-3 flex flex-col gap-2 text-[15px]">
            {["Made to your exact size", "3-ply or 5-ply corrugated board", "Brown or white, plain or printed", "Prices include GST"].map((text) => (
              <li key={text} className="flex items-center gap-2">
                <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} aria-hidden className="size-5 shrink-0 text-primary" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <Link href={findHref} prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-brand-800 underline underline-offset-4 hover:text-primary">
          {complete ? "See ready boxes close to this size" : "Not sure of your size? Find your box"}
        </Link>
      </aside>
    </div>
  )
}
