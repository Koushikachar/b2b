"use client"

import { useId, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon, Calculator01Icon } from "@hugeicons/core-free-icons"
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group"
import { priceForQuantity } from "@/lib/buyer/cart"
import { formatRupees } from "@/lib/format"
import type { CustomerPrices } from "@/lib/pricing"
import { resellerProfit } from "@/lib/profit"
import { cn } from "@/lib/utils"
import { useVariantSelection } from "./variant-selection"

/** "1,299.50" as a number; empty or not a number counts as 0. */
const amount = (text: string) => Math.max(0, Number(text.replace(/[,\s]/g, "")) || 0)

function NumberField({ label, unit, value, onChange, placeholder = "0" }: { label: string; unit: "₹" | "%" | "qty"; value: string; onChange: (value: string) => void; placeholder?: string }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</label>
      <InputGroup className="mt-1 h-10">
        {unit === "₹" ? <InputGroupAddon align="inline-start"><InputGroupText>₹</InputGroupText></InputGroupAddon> : null}
        <InputGroupInput id={id} inputMode="decimal" autoComplete="off" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="font-semibold tabular-nums" />
        {unit !== "%" ? null : <InputGroupAddon align="inline-end"><InputGroupText>{unit}</InputGroupText></InputGroupAddon>}
      </InputGroup>
    </div>
  )
}

/**
 * What a reseller earns on this product, at the price of the chosen option and quantity.
 * An item is what the price is for: one piece, or the chosen pack. Closed until opened; nothing is filled in except the quantity, so it promises nothing.
 */
export function ProfitCalculator({ pricing, gstRate, moq }: { pricing: CustomerPrices; gstRate: number; moq: number }) {
  const { variantId } = useVariantSelection()
  const [sell, setSell] = useState("")
  const [pieces, setPieces] = useState(String(Math.max(1, moq)))
  const [fee, setFee] = useState("")
  const [other, setOther] = useState("")

  const count = Math.max(1, Math.floor(amount(pieces)))
  const buy = priceForQuantity(pricing, variantId === "base" ? null : variantId, count)
  if (buy === null) return null
  const result = resellerProfit({ buy, gstRate, sell: amount(sell), feePct: amount(fee), other: amount(other), pieces: count })
  const ready = amount(sell) > 0
  const loss = result.perPiece < 0

  return (
    <details className="group rounded-xl border border-border bg-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <HugeiconsIcon icon={Calculator01Icon} strokeWidth={2} aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">Profit calculator</span>
          <span className="block text-xs text-muted-foreground">See what you keep when you resell this</span>
        </span>
        <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border p-3">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Selling price per item" unit="₹" value={sell} onChange={setSell} />
          <NumberField label="Quantity" unit="qty" value={pieces} onChange={setPieces} placeholder="1" />
          <NumberField label="Selling site fee" unit="%" value={fee} onChange={setFee} />
          <NumberField label="Other costs per item" unit="₹" value={other} onChange={setOther} placeholder="Delivery, ads" />
        </div>
        <dl className="mt-3 flex flex-col gap-1.5 border-t border-border pt-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">You buy at{gstRate > 0 ? ` (with ${gstRate}% GST)` : ""}</dt>
            <dd className="font-semibold tabular-nums">{formatRupees(result.cost)}</dd>
          </div>
          {ready && result.fee > 0 ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Selling site fee</dt>
              <dd className="font-semibold tabular-nums">{formatRupees(result.fee)}</dd>
            </div>
          ) : null}
        </dl>
        <div role="status" className={cn("mt-3 rounded-lg px-3 py-2.5", !ready ? "bg-muted/60" : loss ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success")}>
          {ready ? (
            <div className="flex items-end justify-between gap-3">
              <p>
                <span className="block text-xs font-medium">{loss ? "Loss" : "Profit"} per item</span>
                <span className="block text-xl leading-7 font-bold tabular-nums">{formatRupees(Math.abs(result.perPiece))}</span>
              </p>
              <p className="text-right text-sm font-semibold tabular-nums">
                <span className="block">{Math.abs(result.marginPct)}% of your price</span>
                <span className="block">{formatRupees(Math.abs(result.total))} on {count.toLocaleString("en-IN")} {count === 1 ? "item" : "items"}</span>
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Enter your selling price to see your profit.</p>
          )}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">An estimate from your own numbers. Our delivery charge, returns and GST on your sale are not included.</p>
      </div>
    </details>
  )
}
