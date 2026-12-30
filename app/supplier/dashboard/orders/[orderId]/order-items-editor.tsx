"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { Delete02Icon, MinusSignIcon, PencilEdit02Icon, PlusSignIcon, Search01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { formatRupees } from "@/lib/format"
import {
  previewOrderEdit,
  saveOrderEdit,
  searchOrderProducts,
  type OrderEditTotals,
  type ProductChoice,
  type RefundChoice,
} from "@/lib/supplier/order-edit-actions"

export type EditableLine = {
  key: string
  productId: string
  variantId: string | null
  title: string
  variantLabel: string | null
  unit: string
  quantity: number
  imageUrl: string | null
}

const keyOf = (productId: string, variantId: string | null) => `${productId}:${variantId ?? ""}`

function Thumb({ url }: { url: string | null }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- storage thumbnails, same as the items table
    <img src={url} alt="" className="size-10 shrink-0 rounded-md border border-border object-cover" />
  ) : (
    <span className="size-10 shrink-0 rounded-md border border-border bg-muted" />
  )
}

/** "Change products": add, remove, more or fewer. The database prices it all. */
export function OrderItemsEditor({ orderId, initial, purse }: {
  orderId: string
  initial: EditableLine[]
  /** Where money goes back to: "Direct2Hub wallet" or "Dropship credits". */
  purse: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [lines, setLines] = useState(initial)
  const [totals, setTotals] = useState<OrderEditTotals | null>(null)
  const [message, setMessage] = useState("")
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<ProductChoice[]>([])
  const [variantPick, setVariantPick] = useState<Record<string, string>>({})
  const [refund, setRefund] = useState<RefundChoice | null>(null)
  const [previewing, startPreview] = useTransition()
  const [searching, startSearch] = useTransition()
  const [saving, startSave] = useTransition()
  const latest = useRef(0)

  const start = () => {
    setLines(initial)
    setTotals(null)
    setMessage("")
    setQuery("")
    setResults([])
    setRefund(null)
    setOpen(true)
  }

  // New amounts from the database whenever the lines change (short pause first).
  useEffect(() => {
    if (!open) return
    const run = ++latest.current
    const timer = setTimeout(() => {
      startPreview(async () => {
        const result = await previewOrderEdit(
          orderId,
          lines.map((l) => ({ product_id: l.productId, variant_id: l.variantId, quantity: l.quantity })),
        ).catch(() => ({ ok: false as const, message: "Check your connection and try again." }))
        if (run !== latest.current) return
        if (result.ok) {
          setTotals(result.totals)
          setMessage("")
        } else {
          setTotals(null)
          setMessage(result.message)
        }
      })
    }, 350)
    return () => clearTimeout(timer)
  }, [open, lines, orderId])

  useEffect(() => {
    if (!open || query.trim().length < 2) return
    const timer = setTimeout(() => {
      startSearch(async () => setResults(await searchOrderProducts(query, orderId).catch(() => [])))
    }, 300)
    return () => clearTimeout(timer)
  }, [open, query, orderId])

  const setQty = (key: string, quantity: number) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, quantity: Math.min(100000, Math.max(1, quantity || 1)) } : l)))

  const add = (product: ProductChoice) => {
    const variant = product.variants.length
      ? product.variants.find((v) => v.id === variantPick[product.id]) ?? product.variants[0]
      : null
    const key = keyOf(product.id, variant?.id ?? null)
    setLines((all) =>
      all.some((l) => l.key === key)
        ? all.map((l) => (l.key === key ? { ...l, quantity: Math.min(100000, l.quantity + 1) } : l))
        : [
            ...all,
            {
              key,
              productId: product.id,
              variantId: variant?.id ?? null,
              title: product.title,
              variantLabel: variant?.label ?? null,
              unit: product.unit,
              quantity: 1,
              imageUrl: product.imageUrl,
            },
          ],
    )
  }

  const priceOf = (line: EditableLine) =>
    totals?.lines.find((t) => t.product_id === line.productId && (t.variant_id ?? null) === line.variantId)?.unit_price

  const save = () =>
    startSave(async () => {
      const result = await saveOrderEdit(
        orderId,
        lines.map((l) => ({ product_id: l.productId, variant_id: l.variantId, quantity: l.quantity })),
        totals && totals.cash_refund > 0 ? refund : null,
      ).catch(() => ({ ok: false as const, message: "Check your connection and try again." }))
      if (!result.ok) {
        setMessage(result.message)
        return
      }
      const back = result.totals.wallet_refund + (refund === "wallet" ? result.totals.cash_refund : 0)
      toast.add({
        type: "success",
        title:
          back > 0
            ? `Order updated. ${formatRupees(back)} went back to the customer's ${purse}.`
            : result.totals.cash_refund > 0
              ? `Order updated. Send ${formatRupees(result.totals.cash_refund)} to the customer, then mark it as sent.`
              : result.totals.balance > 0 && result.totals.paid > 0
                ? `Order updated. ${formatRupees(result.totals.balance)} more to collect.`
                : "Order updated. The customer can see the new products and total.",
      })
      setOpen(false)
      router.refresh()
    })

  const busy = previewing || saving

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={start}>
        <HugeiconsIcon icon={PencilEdit02Icon} strokeWidth={2} data-icon="inline-start" />
        Change products
      </Button>
      <Dialog open={open} onOpenChange={(next) => (saving ? undefined : setOpen(next))}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 sm:max-w-2xl">
          <div>
            <DialogTitle>Change products</DialogTitle>
            <DialogDescription className="mt-1">
              Add, remove or change quantities. New lines use the store price; GST is added. The customer sees the
              update in their order.
            </DialogDescription>
          </div>

          <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1">
            <ul className="divide-y divide-border rounded-lg border border-border" aria-label="Products in this order">
              {lines.map((line) => {
                const price = priceOf(line)
                return (
                  <li key={line.key} className="flex flex-wrap items-center gap-3 p-2.5">
                    <Thumb url={line.imageUrl} />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-sm font-medium">{line.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {[line.variantLabel, price != null ? `${formatRupees(price)} / ${line.unit}` : line.unit]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={`One less ${line.title}`}
                        disabled={line.quantity <= 1}
                        onClick={() => setQty(line.key, line.quantity - 1)}
                      >
                        <HugeiconsIcon icon={MinusSignIcon} strokeWidth={2} />
                      </Button>
                      <Input
                        aria-label={`Quantity of ${line.title}`}
                        inputMode="numeric"
                        className="h-8 w-16 text-center tabular-nums"
                        value={String(line.quantity)}
                        onChange={(e) => setQty(line.key, Number(e.target.value.replace(/\D/g, "")))}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={`One more ${line.title}`}
                        onClick={() => setQty(line.key, line.quantity + 1)}
                      >
                        <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
                      </Button>
                    </div>
                    <span className="w-20 text-right text-sm font-semibold tabular-nums">
                      {price != null ? formatRupees(Math.round(price * line.quantity * 100) / 100) : "—"}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${line.title}`}
                      disabled={lines.length <= 1}
                      onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
                    >
                      <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
                    </Button>
                  </li>
                )
              })}
            </ul>

            <div className="flex flex-col gap-2">
              <label htmlFor="order-add-product" className="text-sm font-medium">
                Add a product
              </label>
              <div className="relative">
                <HugeiconsIcon
                  icon={Search01Icon}
                  strokeWidth={2}
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="order-add-product"
                  type="search"
                  autoComplete="off"
                  className="pl-9"
                  placeholder="Search your products by name"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    if (e.target.value.trim().length < 2) setResults([])
                  }}
                />
              </div>
              {searching ? <p className="text-xs text-muted-foreground">Searching…</p> : null}
              {!searching && query.trim().length >= 2 && results.length === 0 ? (
                <p className="text-xs text-muted-foreground">No products on sale match this name.</p>
              ) : null}
              {results.length > 0 ? (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {results.map((product) => (
                    <li key={product.id} className="flex flex-wrap items-center gap-3 p-2.5">
                      <Thumb url={product.imageUrl} />
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="truncate text-sm font-medium">{product.title}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatRupees(
                            product.variants.find((v) => v.id === variantPick[product.id])?.price ??
                              product.variants[0]?.price ??
                              product.price,
                          )}{" "}
                          / {product.unit}
                        </p>
                      </div>
                      {product.variants.length > 1 ? (
                        <NativeSelect
                          size="sm"
                          aria-label={`Option for ${product.title}`}
                          value={variantPick[product.id] ?? product.variants[0].id}
                          onChange={(e) => setVariantPick((all) => ({ ...all, [product.id]: e.target.value }))}
                        >
                          {product.variants.map((v) => (
                            <NativeSelectOption key={v.id} value={v.id}>
                              {v.label}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      ) : null}
                      <Button type="button" size="sm" variant="outline" onClick={() => add(product)}>
                        <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} data-icon="inline-start" />
                        Add
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-1 rounded-lg bg-muted/60 p-3 text-sm" aria-live="polite">
            {totals ? (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Items ({totals.items})</span>
                  <span className="tabular-nums">{formatRupees(totals.subtotal)}</span>
                </div>
                {totals.discount > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Coupon discount</span>
                    <span className="tabular-nums">−{formatRupees(totals.discount)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">GST</span>
                  <span className="tabular-nums">{formatRupees(totals.gst)}</span>
                </div>
                {totals.wallet > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Paid from {purse}</span>
                    <span className="tabular-nums">−{formatRupees(totals.wallet)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-border pt-1.5 font-semibold">
                  <span>{totals.paid > 0 ? "New total to pay" : "New amount to collect"}</span>
                  <span className="tabular-nums">{formatRupees(totals.to_collect)}</span>
                </div>
                {totals.paid > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Customer already paid</span>
                    <span className="tabular-nums">{formatRupees(totals.paid)}</span>
                  </div>
                ) : null}
                {totals.paid > 0 && totals.balance > 0 ? (
                  <p className="text-xs font-medium text-warning">
                    {formatRupees(totals.balance)} more to collect. The order goes back to &quot;Awaiting payment&quot;
                    for this extra.
                  </p>
                ) : null}
                {totals.wallet_refund > 0 ? (
                  <p className="text-xs font-medium text-success">
                    {formatRupees(totals.wallet_refund)} goes back to the customer&apos;s {purse}.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-muted-foreground">{previewing ? "Working out the new total…" : "—"}</p>
            )}
          </div>

          {totals && totals.cash_refund > 0 ? (
            <fieldset className="flex flex-col gap-2 rounded-lg border border-border p-3 text-sm">
              <legend className="px-1 font-semibold">
                How does the customer get {formatRupees(totals.cash_refund)} back?
              </legend>
              {(
                [
                  ["wallet", `Add it to their ${purse}`, "Done straight away; they can spend it on their next order."],
                  ["manual", "I'll send it myself (UPI / bank)", "The order shows \"Refund due\" until you mark it as sent."],
                ] as const
              ).map(([value, label, hint]) => (
                <label key={value} className="flex cursor-pointer items-start gap-2 rounded-md p-1.5 has-checked:bg-muted">
                  <input
                    type="radio"
                    name="refund-choice"
                    value={value}
                    checked={refund === value}
                    onChange={() => setRefund(value)}
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block font-medium">{label}</span>
                    <span className="block text-xs text-muted-foreground">{hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}

          {message ? (
            <p role="alert" className="text-sm text-destructive">
              {message}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="button" onClick={save} disabled={busy || !totals || !totals.changed || (totals.cash_refund > 0 && !refund)}>
              {saving ? <Spinner className="size-4" /> : null}
              Save changes
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
