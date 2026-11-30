"use client"

import { useId, useRef, useState, useTransition, type PointerEvent as ReactPointerEvent } from "react"
import Image from "next/image"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { cn } from "@/lib/utils"
import type { ArrangeResult, ShowcaseCandidate } from "@/lib/supplier/arrange-actions"
import { ShowcaseAdder } from "./showcase-adder"
import { ViewToggle, useProductView } from "@/components/storefront/view-toggle"

export type ArrangeItem = { id: string; label: string; imageUrl?: string | null }

/**
 * Reorder, then Save; the first item shows first on the home page.
 * - Drag: press and hold the grip (⋮⋮) and move up/down. Pointer events, so
 *   mouse, pen and touch all work (same pattern as the product photo gallery).
 *   With a mouse the whole row can be grabbed.
 * - ↑ / ↓ buttons for precise moves and keyboard use.
 */
export function ArrangeList({
  id,
  title,
  description,
  items: initial,
  emptyText,
  save,
  manage,
}: {
  id: string
  title: string
  description: string
  items: ArrangeItem[]
  emptyText: string
  save: (ids: string[]) => Promise<ArrangeResult>
  /** Winning / Hot Selling: add products from the whole catalogue, remove them. */
  manage?: {
    search: (query: string) => Promise<ShowcaseCandidate[]>
    add: (productId: string) => Promise<ArrangeResult>
    remove: (productId: string) => Promise<ArrangeResult>
  }
}) {
  const [items, setItems] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [pending, startTransition] = useTransition()
  const [dragId, setDragId] = useState<string | null>(null)
  const [filter, setFilter] = useState("")
  const [adding, setAdding] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [view, setView] = useProductView(`arrange-${id}`, "list")
  // Grid only for product lists (they have photos); categories stay a list.
  const grid = Boolean(manage) && view === "grid"
  const dragStart = useRef<{ y: number; moved: boolean } | null>(null)
  // Scopes drop targets to this list (a page has several).
  const listId = useId()

  // Searching narrows the list; reordering needs the full list, so the
  // grip and arrows hide while a search is active.
  const term = filter.trim().toLowerCase()
  const shown = term ? items.filter((item) => item.label.toLowerCase().includes(term)) : items

  const onRemove = async (item: ArrangeItem) => {
    if (!manage) return
    setRemovingId(item.id)
    const result = await manage.remove(item.id)
    setRemovingId(null)
    toast.add({ type: result.ok ? "success" : "error", title: result.message })
    if (result.ok) setItems((current) => current.filter((row) => row.id !== item.id))
  }

  const moveTo = (id: string, toIndex: number) => {
    setItems((current) => {
      const from = current.findIndex((item) => item.id === id)
      if (from < 0 || from === toIndex) return current
      const next = [...current]
      const [moved] = next.splice(from, 1)
      next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, moved)
      return next
    })
    setDirty(true)
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLLIElement>, id: string) => {
    const onGrip = (e.target as HTMLElement).closest("[data-grip]")
    const onButton = (e.target as HTMLElement).closest("button")
    // Touch/pen: only the grip starts a drag (the rest of the row still scrolls the page).
    if (onButton || (e.pointerType !== "mouse" && !onGrip)) return
    if (e.pointerType === "mouse" && e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStart.current = { y: e.clientY, moved: false }
    setDragId(id)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLLIElement>) => {
    const start = dragStart.current
    if (!dragId || !start) return
    if (!start.moved && Math.abs(e.clientY - start.y) < 6) return
    start.moved = true
    const over = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>(`[data-list="${listId}"] [data-item-id]`)?.dataset.itemId
    if (!over || over === dragId) return
    moveTo(dragId, items.findIndex((item) => item.id === over))
  }

  const endDrag = () => {
    dragStart.current = null
    setDragId(null)
  }

  const onSave = () =>
    startTransition(async () => {
      const result = await save(items.map((item) => item.id))
      toast.add({ type: result.ok ? "success" : "error", title: result.message })
      if (result.ok) setDirty(false)
    })

  return (
    <section id={id} className="scroll-mt-24 rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-tight">
            {title} <span className="font-medium text-muted-foreground tabular-nums">({items.length})</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        </div>
        <div className="flex gap-2">
          {manage ? <ViewToggle view={view} onChange={setView} /> : null}
          {manage ? (
            <Button size="sm" variant={adding ? "secondary" : "outline"} onClick={() => setAdding((open) => !open)}>
              <HugeiconsIcon icon={adding ? Cancel01Icon : Add01Icon} strokeWidth={2} />
              {adding ? "Done" : "Add products"}
            </Button>
          ) : null}
          <Button size="sm" onClick={onSave} disabled={!dirty || pending}>
            {pending ? <Spinner className="size-4" /> : null}
            {dirty ? "Save order" : "Saved"}
          </Button>
        </div>
      </div>
      {manage && adding ? (
        <ShowcaseAdder
          listName={title}
          existingIds={new Set(items.map((item) => item.id))}
          search={manage.search}
          add={manage.add}
          onAdded={(item) => setItems((current) => [...current, item])}
        />
      ) : null}
      {items.length > 0 ? (
        <div className="relative border-b border-border px-4 py-2.5">
          <HugeiconsIcon
            icon={Search01Icon}
            strokeWidth={2}
            className="pointer-events-none absolute top-1/2 left-6.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={`Search ${title.toLowerCase()}`}
            aria-label={`Search ${title.toLowerCase()}`}
            className="pl-8"
          />
        </div>
      ) : null}
      {items.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">{emptyText}</p>
      ) : shown.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Nothing here matches “{filter}”.</p>
      ) : (
        <ol
          data-list={listId}
          className={grid ? "grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4" : "divide-y divide-border"}
        >
          {shown.map((item) => {
            const index = items.indexOf(item)
            const grip = term ? null : (
              <span
                data-grip
                aria-hidden
                className={cn(
                  "flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing",
                  grid && "absolute top-1.5 left-1.5 z-10 bg-card/90",
                )}
              >
                <HugeiconsIcon icon={DragDropVerticalIcon} strokeWidth={2} className="size-5" />
              </span>
            )
            const position = (
              <PositionInput
                key={`${item.id}-${index}`}
                position={index + 1}
                max={items.length}
                label={item.label}
                disabled={pending}
                onMove={(to) => moveTo(item.id, to - 1)}
              />
            )
            const thumb =
              item.imageUrl !== undefined ? (
                <span
                  className={cn(
                    "relative shrink-0 overflow-hidden rounded-md border border-border bg-muted",
                    grid ? "aspect-square w-full" : "size-10",
                  )}
                >
                  {item.imageUrl ? (
                    <Image src={item.imageUrl} alt="" fill sizes={grid ? "200px" : "40px"} draggable={false} className="object-cover" />
                  ) : null}
                </span>
              ) : null
            const controls = (
              <span className="flex shrink-0 gap-1">
                {term ? null : (
                  <>
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-9"
                      aria-label={`Move ${item.label} up`}
                      disabled={index === 0 || pending}
                      onClick={() => moveTo(item.id, index - 1)}
                    >
                      <HugeiconsIcon icon={grid ? ArrowLeft01Icon : ArrowUp01Icon} strokeWidth={2} />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-9"
                      aria-label={`Move ${item.label} down`}
                      disabled={index === items.length - 1 || pending}
                      onClick={() => moveTo(item.id, index + 1)}
                    >
                      <HugeiconsIcon icon={grid ? ArrowRight01Icon : ArrowDown01Icon} strokeWidth={2} />
                    </Button>
                  </>
                )}
                {manage ? (
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-9 text-destructive hover:text-destructive"
                    aria-label={`Remove ${item.label} from ${title}`}
                    disabled={removingId !== null || pending}
                    onClick={() => onRemove(item)}
                  >
                    {removingId === item.id ? <Spinner className="size-4" /> : <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />}
                  </Button>
                ) : null}
              </span>
            )
            return (
              <li
                key={item.id}
                data-item-id={item.id}
                onPointerDown={term ? undefined : (e) => onPointerDown(e, item.id)}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={cn(
                  "select-none",
                  grid
                    ? "relative flex flex-col gap-2 rounded-lg border border-border bg-card p-2"
                    : "flex items-center gap-2 px-2 py-2 sm:gap-3 sm:px-4",
                  !term && "[@media(pointer:fine)]:cursor-grab",
                  dragId === item.id && "relative z-10 bg-brand-50 shadow-md ring-1 ring-primary/40 [@media(pointer:fine)]:cursor-grabbing",
                )}
              >
                {grid ? (
                  <>
                    {grip}
                    {thumb}
                    <span className="line-clamp-2 min-h-10 text-sm font-medium">{item.label}</span>
                    <span className="flex flex-wrap items-center justify-between gap-1">
                      {position}
                      {controls}
                    </span>
                  </>
                ) : (
                  <>
                    {grip}
                    {position}
                    {thumb}
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.label}</span>
                    {controls}
                  </>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

/**
 * The row's position, editable: type 15 and press Enter (or leave the box) to
 * move the product to 15th. Works while searching, so a product can be found
 * and placed without dragging through the list.
 */
function PositionInput({
  position,
  max,
  label,
  disabled,
  onMove,
}: {
  position: number
  max: number
  label: string
  disabled: boolean
  onMove: (to: number) => void
}) {
  const [value, setValue] = useState(String(position))
  const commit = () => {
    const to = Math.round(Number(value))
    if (Number.isFinite(to) && to >= 1 && to !== position) onMove(Math.min(to, max))
    else setValue(String(position))
  }
  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={max}
      value={value}
      disabled={disabled}
      aria-label={`Position of ${label}`}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur()
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="h-8 w-12 shrink-0 rounded-md border border-border bg-background text-center text-sm font-bold tabular-nums [appearance:textfield] focus:border-primary focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
    />
  )
}
