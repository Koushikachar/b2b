"use client"

import { useState } from "react"
import Link from "next/link"
import { ProductImage } from "@/components/storefront/product-image"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { publicImageUrl } from "@/lib/storage"
import type { ViewedProduct } from "@/lib/supplier/viewed-products"

const PAGE = 50
const SORTS: Record<string, { label: string; by: (a: ViewedProduct, b: ViewedProduct) => number }> = {
  views: { label: "Most viewed", by: (a, b) => b.views - a.views || b.adds - a.adds },
  viewers: { label: "Most people viewed", by: (a, b) => b.viewers - a.viewers || b.views - a.views },
  adds: { label: "Most added to cart", by: (a, b) => b.adds - a.adds || b.views - a.views },
  never: { label: "Viewed most, never added", by: (a, b) => Number(a.adds > 0) - Number(b.adds > 0) || b.views - a.views },
}
const number = (value: number) => value.toLocaleString("en-IN")

/** Every product people looked at or put in a cart, numbered in the chosen order. */
export function ViewedProducts({ products }: { products: ViewedProduct[] }) {
  const [sort, setSort] = useState("views")
  const [query, setQuery] = useState("")
  const [shown, setShown] = useState(PAGE)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  // Numbered before searching, so a searched product keeps its place.
  const rows = [...products]
    .sort(SORTS[sort].by)
    .map((product, i) => ({ ...product, place: i + 1 }))
    .filter((p) => words.every((word) => `${p.title} ${p.sku ?? ""}`.toLowerCase().includes(word)))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Input
          type="search"
          aria-label="Search viewed products"
          placeholder="Search name or SKU…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setShown(PAGE)
          }}
          className="min-w-48 flex-1 sm:max-w-xs"
        />
        <NativeSelect aria-label="Order of the list" value={sort} onChange={(e) => setSort(e.target.value)}>
          {Object.entries(SORTS).map(([key, { label }]) => (
            <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {rows.length === 0 ? (
        <Empty>
          <EmptyTitle>No products match</EmptyTitle>
          <EmptyDescription>Try another word.</EmptyDescription>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">#</TableHead>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Views</TableHead>
              <TableHead className="text-right">People</TableHead>
              <TableHead className="text-right">Added to cart</TableHead>
              <TableHead className="text-right">People who added</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, shown).map((p) => (
              <TableRow key={p.productId}>
                <TableCell className="text-muted-foreground tabular-nums">{p.place}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="relative size-12 shrink-0 overflow-hidden rounded-md border border-border bg-white">
                      <ProductImage src={p.image ? publicImageUrl("product_images", p.image) : null} alt="" sizes="48px" />
                    </div>
                    <div className="min-w-0">
                      <Link href={`/supplier/dashboard/products/${p.productId}/edit`} className="block max-w-44 truncate font-medium hover:underline sm:max-w-56 lg:max-w-md">
                        {p.title}
                      </Link>
                      <span className="block max-w-44 truncate text-xs text-muted-foreground sm:max-w-56 lg:max-w-md">
                        {[p.sku, p.inStock ? null : "Sold out or not listed"].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{number(p.views)}</TableCell>
                <TableCell className="text-right tabular-nums">{number(p.viewers)}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{number(p.adds)}</TableCell>
                <TableCell className="text-right tabular-nums">{number(p.adders)}</TableCell>
              </TableRow>
            ))}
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
