"use client"

import Image from "next/image"
import { HugeiconsIcon } from "@hugeicons/react"
import { Factory01Icon, Invoice01Icon, TruckDeliveryIcon } from "@hugeicons/core-free-icons"
import type { GalleryImage } from "@/components/storefront/product-gallery"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { packRupees, packText, piecePrice, priceWithGst, sortPackGroups } from "@/shops/package/sizes-and-prices"
import { publicTransformedImageUrl } from "@/lib/storage"
import { cn } from "@/lib/utils"
import { attributeGroups, attrsOf, imageForValue, useVariantSelection, type SelectableVariant } from "@/app/(storefront)/products/[id]/variant-selection"

/** More values than this (92 sample sizes) are a list to pick from, not buttons. */
const MAX_BUTTONS = 24

const PROMISES = [
  { icon: Invoice01Icon, label: "GST included" },
  { icon: TruckDeliveryIcon, label: "Free delivery" },
  { icon: Factory01Icon, label: "Factory direct" },
]

/**
 * Package price and options: the price per box and the pack total, both with GST,
 * then the paper, shade or size, and the pack last. A pack not made in the chosen
 * paper (logo printing starts at 500 boxes) can be seen but not picked.
 */
export function PackagePricePanel({ title, basePrice, gstRate, variants, images }: {
  title: string
  basePrice: number | null
  gstRate: number | null
  variants: SelectableVariant[]
  images: GalleryImage[]
}) {
  const { variantId, setVariantId } = useVariantSelection()
  const selected = variants.find((v) => v.id === variantId)
  const net = selected?.customer_price ?? basePrice
  const price = net != null ? priceWithGst(net, gstRate) : null
  const packLabel = selected?.label ?? title
  const piece = piecePrice(packLabel, price)
  const groups = sortPackGroups(attributeGroups(variants))
  const chosen = selected ? attrsOf(selected) : {}
  const last = groups.at(-1)

  // The first groups lead: choosing one keeps the pack when it exists, else takes the smallest one that does.
  function find(name: string, value: string) {
    const before = groups.slice(0, groups.findIndex((g) => g.name === name)).map((g) => g.name)
    const fits = (v: SelectableVariant, names: string[]) => attrsOf(v)[name] === value && names.every((n) => attrsOf(v)[n] === chosen[n])
    const others = groups.map((g) => g.name).filter((n) => n !== name)
    const open = variants.filter((v) => !v.soldOut)
    return open.find((v) => fits(v, others)) ?? open.find((v) => fits(v, before))
  }

  /** Made in this choice, but none left. */
  function isSoldOut(name: string, value: string) {
    const before = groups.slice(0, groups.findIndex((g) => g.name === name)).map((g) => g.name)
    return variants.some((v) => v.soldOut && attrsOf(v)[name] === value && before.every((n) => attrsOf(v)[n] === chosen[n]))
  }

  // Sold-out packs do not make the minimum higher.
  const smallest = last && groups.length > 1 ? last.values.find((value) => find(last.name, value) || isSoldOut(last.name, value)) : undefined
  const startsLater = last && smallest && smallest !== last.values[0]

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
        <p className="flex flex-wrap items-baseline gap-x-1.5" aria-live="polite">
          <span className="text-3xl font-bold tracking-tight text-foreground tabular-nums">
            {piece ? packRupees(piece.price) : price != null ? packRupees(price) : "Price on request"}
          </span>
          {piece ? <span className="text-base text-brand-800">/ {piece.unit}</span> : null}
        </p>
        {piece && price != null ? (
          <p className="mt-1 text-sm">
            Total: <span className="font-bold tabular-nums">{packRupees(price)}</span> for {packText(packLabel)}
          </p>
        ) : null}
        <ul className="mt-3 flex flex-wrap gap-2">
          {PROMISES.map(({ icon, label }) => (
            <li key={label} className="flex items-center gap-1.5 rounded-md border border-brand-200 bg-card px-2 py-1 text-xs font-semibold">
              <HugeiconsIcon icon={icon} strokeWidth={2} aria-hidden className="size-4 text-primary" />
              {label}
            </li>
          ))}
        </ul>
      </div>

      {groups.map((group) => (
        <fieldset key={group.name}>
          <legend className="text-sm">
            <span className="font-semibold">{group.name}:</span> {chosen[group.name]}
          </legend>
          {group.values.length > MAX_BUTTONS ? (
            <NativeSelect
              aria-label={group.name}
              value={chosen[group.name]}
              onChange={(event) => setVariantId(find(group.name, event.target.value)?.id ?? variantId)}
              className="mt-2 w-full [&_select]:h-11 [&_select]:text-base"
            >
              {group.values.map((value) => (
                <NativeSelectOption key={value} value={value} disabled={!find(group.name, value)}>{find(group.name, value) ? value : `${value} (sold out)`}</NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <div className={cn("mt-2 grid grid-cols-2 gap-2", group.values.length > 8 && "sm:grid-cols-3")}>
              {group.values.map((value) => {
                const active = chosen[group.name] === value
                const match = find(group.name, value)
                const swatch = group.name === "Shade" ? images[imageForValue(images, value)] : undefined
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    disabled={!match}
                    onClick={() => match && setVariantId(match.id)}
                    className={cn(
                      "press flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 py-1.5 text-sm text-left leading-tight font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:border-dashed disabled:bg-muted disabled:text-muted-foreground",
                      swatch && "justify-start px-1.5",
                      active ? "border-primary bg-brand-100 font-semibold ring-1 ring-primary" : "border-border bg-card enabled:hover:border-primary",
                    )}
                  >
                    {swatch ? (
                      <Image
                        src={publicTransformedImageUrl("product_images", swatch.path, { width: 128, height: 128, fit: "cover" })}
                        alt=""
                        width={36}
                        height={36}
                        className="size-9 shrink-0 rounded-md object-cover"
                      />
                    ) : null}
                    <span>
                      {value}
                      {!match && isSoldOut(group.name, value) ? <span className="block text-xs font-semibold">Sold out</span> : null}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          {group === last && startsLater ? (
            <p className="mt-2 text-sm font-medium text-brand-800">
              {groups.slice(0, -1).map((g) => chosen[g.name]).join(", ")}: minimum {smallest}.
            </p>
          ) : null}
        </fieldset>
      ))}
    </div>
  )
}
