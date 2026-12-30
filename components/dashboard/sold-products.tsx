"use client"

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatRupees } from "@/lib/format"
import type { SoldProduct } from "@/lib/supplier/product-analytics"

const PAGE = 25
const SORTS: Record<string, { label: string; by: (a: SoldProduct, b: SoldProduct) => number }> = {
  units: { label: "Highest units sold", by: (a, b) => b.units - a.units },
  sales: { label: "Highest sales", by: (a, b) => b.revenue - a.revenue },
  orders: { label: "Most orders", by: (a, b) => b.orders - a.orders },
  recent: { label: "Sold most recently", by: (a, b) => b.lastSoldAt.localeCompare(a.lastSoldAt) },
  least: { label: "Lowest units sold", by: (a, b) => a.units - b.units },
}
const rupees = (value: number) => formatRupees(Math.round(value * 100) / 100)

/** Every product sold in the period, with search, category and order. */
export function SoldProducts({ products }: { products: SoldProduct[] }) {
  const [sort, setSort] = useState("units")
  const [category, setCategory] = useState("")
  const [query, setQuery] = useState("")
  const [shown, setShown] = useState(PAGE)

  const categories = [...new Set(products.map((p) => p.category))].sort()
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const rows = products
    .filter((p) => (!category || p.category === category) && words.every((w) => `${p.title} ${p.sku ?? ""}`.toLowerCase().includes(w)))
    .sort((a, b) => SORTS[sort].by(a, b) || a.title.localeCompare(b.title))
  const units = rows.reduce((sum, p) => sum + p.units, 0)
  const sales = rows.reduce((sum, p) => sum + p.revenue, 0)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Input
          type="search"
          aria-label="Search sold products"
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
        <NativeSelect
          aria-label="Category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value)
            setShown(PAGE)
          }}
        >
          <NativeSelectOption value="">All categories</NativeSelectOption>
          {categories.map((name) => (
            <NativeSelectOption key={name} value={name}>{name}</NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
        {rows.length} product{rows.length === 1 ? "" : "s"} · {units.toLocaleString("en-IN")} units · {rupees(sales)}
      </p>
      {rows.length === 0 ? (
        <Empty>
          <EmptyTitle>No products match</EmptyTitle>
          <EmptyDescription>Try another word or category.</EmptyDescription>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">#</TableHead>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Units</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Sales</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, shown).map((p, i) => (
              <TableRow key={p.productId}>
                <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                <TableCell>
                  <Link href={`/supplier/dashboard/products/${p.productId}/edit`} className="block max-w-56 truncate font-medium hover:underline lg:max-w-md">
                    {p.title}
                  </Link>
                  <span className="block max-w-56 truncate text-xs text-muted-foreground lg:max-w-md">
                    {[p.sku, p.category].filter(Boolean).join(" · ")}
                  </span>
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">{p.units.toLocaleString("en-IN")}</TableCell>
                <TableCell className="text-right tabular-nums">{p.orders}</TableCell>
                <TableCell className="text-right tabular-nums">{rupees(p.revenue)}</TableCell>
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
