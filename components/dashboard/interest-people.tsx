"use client"

import Link from "next/link"
import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDateTime } from "@/lib/format"
import { customerLabel } from "@/lib/supplier/customers"
import type { InterestPerson } from "@/lib/supplier/interest-analytics"

const PAGE = 25

/** Everyone who answered the question, with what they chose. */
export function InterestPeople({ people, names }: {
  people: InterestPerson[]
  /** Saved answer to the category's name, most chosen first. */
  names: [string, string][]
}) {
  const [query, setQuery] = useState("")
  const [choice, setChoice] = useState("")
  const [shown, setShown] = useState(PAGE)
  const nameOf = new Map(names)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const rows = people.filter(
    (p) => (!choice || p.choices.includes(choice)) && words.every((w) => `${p.name ?? "guest"} ${p.phone ?? ""} ${p.city ?? ""} ${p.other ?? ""}`.toLowerCase().includes(w)),
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Input
          type="search"
          aria-label="Search people"
          placeholder="Search name, mobile, city…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setShown(PAGE)
          }}
          className="min-w-48 flex-1 sm:max-w-xs"
        />
        <NativeSelect
          aria-label="Category"
          value={choice}
          onChange={(e) => {
            setChoice(e.target.value)
            setShown(PAGE)
          }}
        >
          <NativeSelectOption value="">All categories</NativeSelectOption>
          {names.map(([value, name]) => (
            <NativeSelectOption key={value} value={value}>{name}</NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {rows.length === 0 ? (
        <Empty>
          <EmptyTitle>Nobody matches</EmptyTitle>
          <EmptyDescription>Try another word or category.</EmptyDescription>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Mobile</TableHead>
              <TableHead>Categories chosen</TableHead>
              <TableHead className="text-right">Answered</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, shown).map((p) => (
              <TableRow key={p.key}>
                <TableCell>
                  {p.customerId ? (
                    <Link href={`/supplier/dashboard/audience/${p.customerId}`} className="block font-semibold text-brand-700 hover:underline">
                      {customerLabel({ name: p.name ?? "", phone: p.phone ?? "" }) || "Open customer"}
                    </Link>
                  ) : (
                    <span className="block font-medium">{p.name ?? "Guest"}</span>
                  )}
                  {p.city ? <span className="text-xs text-muted-foreground">{p.city}</span> : null}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {p.phone ? <a href={`tel:${p.phone}`} className="hover:underline">{p.phone}</a> : <span className="text-muted-foreground">{p.customerId ? "No number" : "Not signed in"}</span>}
                </TableCell>
                <TableCell>
                  <span className="flex max-w-lg flex-wrap gap-1.5 whitespace-normal">
                    {p.choices.map((value) => (
                      <Badge key={value} variant="secondary">{nameOf.get(value) ?? value}</Badge>
                    ))}
                    {p.other ? <span className="text-sm text-muted-foreground">“{p.other}”</span> : null}
                  </span>
                </TableCell>
                <TableCell className="text-right whitespace-nowrap text-muted-foreground">{formatDateTime(p.answeredAt)}</TableCell>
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
