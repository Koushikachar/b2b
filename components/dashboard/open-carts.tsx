"use client"

import { useState } from "react"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { WhatsappIcon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDateMed, formatMoney } from "@/lib/format"
import { whatsappContactLink } from "@/lib/orders/whatsapp-link"
import { customerLabel } from "@/lib/supplier/customers"
import { cartReminder } from "@/lib/supplier/cart-reminder"
import type { OpenCart } from "@/lib/supplier/open-carts"

const PAGE = 25
const SHOWN = 3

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
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>In their cart</TableHead>
              <TableHead className="text-right">Value</TableHead>
              <TableHead>Last change</TableHead>
              <TableHead className="text-right">Remind</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, shown).map((cart) => {
              const all = opened.includes(cart.buyerId)
              const label = customerLabel({ name: cart.name ?? "Name not added", phone: cart.phone ?? "" })
              // Nothing to remind about when every product has sold out.
              const link = cart.items.some((item) => item.inStock) ? whatsappContactLink(cart.phone, cartReminder(cart, shop, money, cartUrl)) : null
              return (
                <TableRow key={cart.buyerId} className="align-top">
                  <TableCell>
                    {cart.customerId ? (
                      <Link href={`/supplier/dashboard/audience/${cart.customerId}`} className="block font-semibold text-brand-700 hover:underline">{label}</Link>
                    ) : (
                      <span className="block font-semibold">{label}</span>
                    )}
                    {cart.phone ? (
                      <a href={`tel:${cart.phone}`} className="text-sm text-muted-foreground tabular-nums hover:underline">{cart.phone}</a>
                    ) : (
                      <span className="text-sm text-muted-foreground">No number</span>
                    )}
                    {cart.city ? <span className="block text-xs text-muted-foreground">{cart.city}</span> : null}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <ul className="flex max-w-xl min-w-56 flex-col gap-1 text-sm">
                      {cart.items.slice(0, all ? undefined : SHOWN).map((item, i) => (
                        <li key={i} className="flex justify-between gap-4">
                          <span className="min-w-0">
                            <span className="line-clamp-1">{item.title}</span>
                            {item.inStock ? null : <span className="text-xs text-destructive">Sold out or not listed now</span>}
                          </span>
                          <span className="shrink-0 text-muted-foreground tabular-nums">{item.quantity} · {money(item.total)}</span>
                        </li>
                      ))}
                    </ul>
                    {cart.items.length > SHOWN ? (
                      <button
                        type="button"
                        aria-expanded={all}
                        onClick={() => setOpened((now) => (all ? now.filter((id) => id !== cart.buyerId) : [...now, cart.buyerId]))}
                        className="mt-1 min-h-6 text-sm font-semibold text-brand-700 hover:underline"
                      >
                        {all ? "Show less" : `Show all ${cart.items.length} products`}
                      </button>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{money(cart.value)}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateMed(cart.updatedAt)}</TableCell>
                  <TableCell className="text-right">
                    {!cart.marketing ? (
                      <span className="text-xs text-muted-foreground">Does not want messages</span>
                    ) : link ? (
                      <Button size="sm" variant="outline" nativeButton={false} render={<a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Remind ${label} on WhatsApp`} />}>
                        <HugeiconsIcon icon={WhatsappIcon} strokeWidth={2} aria-hidden />
                        WhatsApp
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">{cart.phone ? "Nothing in stock" : "No number"}</span>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
      {rows.length > shown ? (
        <Button variant="outline" className="self-center" onClick={() => setShown(shown + PAGE)}>
          Show more ({rows.length - shown} left)
        </Button>
      ) : null}
    </div>
  )
}
