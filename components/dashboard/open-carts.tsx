"use client"

import { useState } from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { UserIcon, WhatsappIcon } from "@hugeicons/core-free-icons"
import { ProductImage } from "@/components/storefront/product-image"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { formatDateMed, formatMoney } from "@/lib/format"
import { publicImageUrl } from "@/lib/storage"
import { whatsappContactLink } from "@/lib/orders/whatsapp-link"
import { customerLabel } from "@/lib/supplier/customers"
import { cartReminder } from "@/lib/supplier/cart-reminder"
import type { OpenCart } from "@/lib/supplier/open-carts"

const PAGE = 25
/** Products shown before "Show all": one row on a wide screen, and on anything narrower. */
const WIDE = 10
const NARROW = 6

/** Who has what in their cart, with a WhatsApp reminder the team member sends themselves. */
export function OpenCarts({ carts, shop, credits, cartUrl }: { carts: OpenCart[]; shop: string; credits: boolean; cartUrl: string }) {
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState("newest")
  const [shown, setShown] = useState(PAGE)
  const [opened, setOpened] = useState<string[]>([])
  const money = (value: number) => formatMoney(value, credits)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const rows = carts.filter((cart) => {
    const text = `${cart.name ?? ""} ${cart.phone ?? ""} ${cart.city ?? ""} ${cart.items.map((item) => `${item.title} ${item.sku ?? ""}`).join(" ")}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
  if (sort === "value") rows.sort((a, b) => b.value - a.value)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Input
          type="search"
          aria-label="Search carts"
          placeholder="Search name, mobile, product…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setShown(PAGE)
          }}
          className="min-w-48 flex-1 sm:max-w-xs"
        />
        <NativeSelect aria-label="Sort carts" value={sort} onChange={(e) => setSort(e.target.value)}>
          <NativeSelectOption value="newest">Newest first</NativeSelectOption>
          <NativeSelectOption value="value">Highest value first</NativeSelectOption>
        </NativeSelect>
      </div>
      {rows.length === 0 ? (
        <Empty>
          <EmptyTitle>No cart matches</EmptyTitle>
          <EmptyDescription>Try another name, number or product.</EmptyDescription>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.slice(0, shown).map((cart) => {
            const all = opened.includes(cart.buyerId)
            const label = customerLabel({ name: cart.name ?? "Name not added", phone: cart.phone ?? "" })
            const name = cart.name && cart.name !== "Name not added" ? cart.name : null
            // Nothing to remind about when every product has sold out.
            const link = cart.items.some((item) => item.inStock) ? whatsappContactLink(cart.phone, cartReminder(cart, shop, money, cartUrl)) : null
            return (
              <li key={cart.buyerId}>
                <Card className="gap-4! [--card-spacing:--spacing(4)]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-(--card-spacing)">
                    <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
                      <Avatar size="lg" aria-hidden>
                        <AvatarFallback className="bg-brand-50 font-semibold text-brand-700">{name ? name.charAt(0).toUpperCase() : <HugeiconsIcon icon={UserIcon} strokeWidth={2} className="size-5" />}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        {cart.customerId ? (
                          <Link href={`/supplier/dashboard/audience/${cart.customerId}`} className="block truncate text-base font-semibold hover:text-brand-700 hover:underline">{name ?? "Name not added"}</Link>
                        ) : (
                          <span className="block truncate text-base font-semibold">{name ?? "Name not added"}</span>
                        )}
                        <p className="text-sm text-muted-foreground">
                          {cart.phone ? <a href={`tel:${cart.phone}`} className="inline-block py-0.5 tabular-nums hover:underline">{cart.phone}</a> : "No number"}
                          {cart.city ? ` · ${cart.city}` : null}
                        </p>
                      </div>
                    </div>
                    <div className="sm:text-right">
                      <p className="text-lg leading-6 font-bold tabular-nums">{money(Math.round(cart.value))}</p>
                      <p className="text-sm text-muted-foreground">
                        {cart.items.length} {cart.items.length === 1 ? "product" : "products"} · {formatDateMed(cart.updatedAt)}
                      </p>
                    </div>
                    {!cart.marketing ? (
                      <span className="text-sm text-muted-foreground">Does not want messages</span>
                    ) : link ? (
                      <Button
                        className="bg-whatsapp-dark text-white hover:bg-whatsapp-dark/90 max-sm:w-full"
                        nativeButton={false}
                        render={<a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Remind ${label} on WhatsApp`} />}
                      >
                        <HugeiconsIcon icon={WhatsappIcon} strokeWidth={2} aria-hidden />
                        Remind on WhatsApp
                      </Button>
                    ) : cart.phone ? (
                      <span className="text-sm text-muted-foreground">Nothing in stock</span>
                    ) : null}
                  </div>
                  <ul className="grid grid-cols-3 gap-3 px-(--card-spacing) md:grid-cols-6 xl:grid-cols-10">
                    {cart.items.slice(0, all ? undefined : WIDE).map((item, i) => (
                      <li key={i} className={!all && i >= NARROW ? "min-w-0 max-xl:hidden" : "min-w-0"}>
                        <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-white">
                          <div className={item.inStock ? "size-full" : "size-full opacity-50"}>
                            <ProductImage src={item.image ? publicImageUrl("product_images", item.image) : null} alt="" sizes="(min-width: 768px) 160px, 30vw" />
                          </div>
                          <span className="absolute right-1 bottom-1 rounded-sm bg-foreground px-1.5 py-0.5 text-xs font-semibold text-background tabular-nums">
                            <span className="sr-only">Quantity </span>× {item.quantity}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-4" title={item.title}>{item.title}</p>
                        <p className="text-sm font-semibold tabular-nums">{money(Math.round(item.total))}</p>
                        {item.inStock ? null : <p className="text-xs text-destructive">Sold out or not listed</p>}
                      </li>
                    ))}
                  </ul>
                  {cart.items.length > NARROW ? (
                    <button
                      type="button"
                      aria-expanded={all}
                      onClick={() => setOpened((now) => (all ? now.filter((id) => id !== cart.buyerId) : [...now, cart.buyerId]))}
                      className={`mx-(--card-spacing) min-h-6 self-start text-sm font-semibold text-brand-700 hover:underline ${cart.items.length <= WIDE ? "xl:hidden" : ""}`}
                    >
                      {all ? "Show less" : `Show all ${cart.items.length} products`}
                    </button>
                  ) : null}
                </Card>
              </li>
            )
          })}
        </ul>
      )}
      {rows.length > shown ? (
        <Button variant="outline" className="self-center" onClick={() => setShown(shown + PAGE)}>
          Show more ({rows.length - shown} left)
        </Button>
      ) : null}
    </div>
  )
}
