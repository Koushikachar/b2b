"use client"

import { useState } from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { UserIcon, WhatsappIcon } from "@hugeicons/core-free-icons"
import { ProductImage } from "@/components/storefront/product-image"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { formatDateMed, formatMoney } from "@/lib/format"
import { publicImageUrl } from "@/lib/storage"
import { whatsappContactLink } from "@/lib/orders/whatsapp-link"
import { customerLabel } from "@/lib/supplier/customers"
import { cartReminder, reachedMinimum } from "@/lib/supplier/cart-reminder"
import type { OpenCart } from "@/lib/supplier/open-carts"

const PAGE = 25
/** Products shown before "Show all": one row on a wide screen, and on anything narrower. */
const WIDE = 10
const NARROW = 6

type Part = "all" | "reached" | "below"

/** "15:40", the same on the server and in every browser. */
const timeIn = (value: string) => new Date(value).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })

/**
 * Who has what in their cart, or in a checkout they started, with a WhatsApp reminder the team
 * member sends themselves.
 */
export function OpenCarts({ carts, shop, credits, cartUrl, minimum, checkouts = false }: {
  carts: OpenCart[]
  shop: string
  credits: boolean
  cartUrl: string
  /** The shop's minimum order; 0 = none, so there is nothing to filter. */
  minimum: number
  /** A list of started checkouts instead of open carts. */
  checkouts?: boolean
}) {
  const [part, setPart] = useState<Part>("all")
  const [ordered, setOrdered] = useState("")
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState("newest")
  const [shown, setShown] = useState(PAGE)
  const [opened, setOpened] = useState<string[]>([])
  const money = (value: number) => formatMoney(value, credits)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const reached = carts.filter((cart) => reachedMinimum(cart, minimum)).length
  const parts: [Part, string, number][] = [
    ["all", checkouts ? "All checkouts" : "All carts", carts.length],
    ["reached", `Minimum reached (${money(minimum)} or more)`, reached],
    ["below", `Below ${money(minimum)}`, carts.length - reached],
  ]
  const rows = carts.filter((cart) => {
    if (part !== "all" && reachedMinimum(cart, minimum) !== (part === "reached")) return false
    if (ordered && Boolean(cart.orderReference) !== (ordered === "yes")) return false
    const text = `${cart.name ?? ""} ${cart.phone ?? ""} ${cart.city ?? ""} ${cart.items.map((item) => `${item.title} ${item.sku ?? ""}`).join(" ")}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
  if (sort === "value") rows.sort((a, b) => b.value - a.value)

  return (
    <div className="flex flex-col gap-3">
      {minimum > 0 ? (
        <div role="group" aria-label="Minimum order" className="flex flex-wrap gap-1.5">
          {parts.map(([key, text, count]) => (
            <Button
              key={key}
              size="sm"
              variant={part === key ? "default" : "outline"}
              aria-pressed={part === key}
              onClick={() => {
                setPart(key)
                setShown(PAGE)
              }}
            >
              {text} <span className="tabular-nums">· {count}</span>
            </Button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Input
          type="search"
          aria-label={checkouts ? "Search checkouts" : "Search carts"}
          placeholder="Search name, mobile, product…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setShown(PAGE)
          }}
          className="min-w-48 flex-1 sm:max-w-xs"
        />
        <NativeSelect aria-label="Order of the list" value={sort} onChange={(e) => setSort(e.target.value)}>
          <NativeSelectOption value="newest">Newest first</NativeSelectOption>
          <NativeSelectOption value="value">Highest value first</NativeSelectOption>
        </NativeSelect>
        {checkouts ? (
          <NativeSelect
            aria-label="Ordered or not"
            value={ordered}
            onChange={(e) => {
              setOrdered(e.target.value)
              setShown(PAGE)
            }}
          >
            <NativeSelectOption value="">Ordered or not</NativeSelectOption>
            <NativeSelectOption value="no">Not ordered</NativeSelectOption>
            <NativeSelectOption value="yes">Ordered</NativeSelectOption>
          </NativeSelect>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <Empty>
          <EmptyTitle>{checkouts ? "No checkout matches" : "No cart matches"}</EmptyTitle>
          <EmptyDescription>Try another filter, name, number or product.</EmptyDescription>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.slice(0, shown).map((cart) => {
            const all = opened.includes(cart.key)
            const label = customerLabel({ name: cart.name ?? "Name not added", phone: cart.phone ?? "" })
            const name = cart.name && cart.name !== "Name not added" ? cart.name : null
            // Nothing to remind about when every product has sold out.
            const link = cart.items.some((item) => item.inStock) ? whatsappContactLink(cart.phone, cartReminder(cart, shop, money, cartUrl)) : null
            return (
              <li key={cart.key}>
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
                        {cart.items.length} {cart.items.length === 1 ? "product" : "products"} · {formatDateMed(cart.updatedAt)}{checkouts ? `, ${timeIn(cart.updatedAt)}` : null}
                      </p>
                    </div>
                    {checkouts ? (
                      <Badge variant={cart.orderReference ? "success" : "warning"}>{cart.orderReference ? `Ordered ${cart.orderReference}` : "Not ordered"}</Badge>
                    ) : null}
                    {cart.orderReference ? null : !cart.marketing ? (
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
                      onClick={() => setOpened((now) => (all ? now.filter((id) => id !== cart.key) : [...now, cart.key]))}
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
