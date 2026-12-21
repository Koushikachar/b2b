"use client"

import { useEffect, useState, useTransition } from "react"
import Image from "next/image"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import type { ArrangeResult, ShowcaseCandidate } from "@/lib/supplier/arrange-actions"

/**
 * "Add products" panel: search every live product of this supplier and add
 * it to the list (Winning or Hot Selling). Results refresh as you type.
 */
export function ShowcaseAdder({
  listName,
  existingIds,
  search,
  add,
  onAdded,
}: {
  listName: string
  existingIds: Set<string>
  search: (query: string) => Promise<ShowcaseCandidate[]>
  add: (productId: string) => Promise<ArrangeResult>
  onAdded: (item: ShowcaseCandidate) => void
}) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<ShowcaseCandidate[] | null>(null)
  const [searching, startSearch] = useTransition()
  const [addingId, setAddingId] = useState<string | null>(null)

  // Debounced: one request after typing pauses, the latest query wins.
  useEffect(() => {
    let live = true
    const timer = window.setTimeout(() => {
      startSearch(async () => {
        const found = await search(query)
        if (live) setResults(found)
      })
    }, 250)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [query, search])

  const onAdd = async (item: ShowcaseCandidate) => {
    setAddingId(item.id)
    const result = await add(item.id)
    setAddingId(null)
    toast.add({ type: result.ok ? "success" : "error", title: result.message })
    if (result.ok) onAdded(item)
  }

  return (
    <div className="border-b border-border bg-muted/40 p-4">
      <label className="text-xs font-semibold text-muted-foreground" htmlFor={`add-${listName}`}>
        Search all your products to add to {listName}
      </label>
      <div className="relative mt-1.5">
        <Input
          id={`add-${listName}`}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Product name or SKU"
          autoComplete="off"
        />
        {searching ? <Spinner className="absolute top-1/2 right-3 size-4 -translate-y-1/2" /> : null}
      </div>
      <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border bg-card">
        {results === null ? (
          <li className="p-3 text-sm text-muted-foreground">Searching…</li>
        ) : results.length === 0 ? (
          <li className="p-3 text-sm text-muted-foreground">No live products match “{query}”.</li>
        ) : (
          results.map((item) => {
            const inList = existingIds.has(item.id)
            return (
              <li key={item.id} className="flex items-center gap-3 px-3 py-2">
                <span className="relative size-9 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
                  {item.imageUrl ? <Image src={item.imageUrl} alt="" fill sizes="36px" className="object-cover" /> : null}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm">{item.label}</span>
                {inList ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                    <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-4" />
                    Added
                  </span>
                ) : (
                  <Button size="sm" variant="outline" disabled={addingId !== null} onClick={() => onAdd(item)}>
                    {addingId === item.id ? <Spinner className="size-4" /> : <HugeiconsIcon icon={Add01Icon} strokeWidth={2} />}
                    Add
                  </Button>
                )}
              </li>
            )
          })
        )}
      </ul>
    </div>
  )
}
