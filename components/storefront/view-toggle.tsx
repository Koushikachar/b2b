"use client"

import { useEffect, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { GridViewIcon, ListViewIcon } from "@hugeicons/core-free-icons"
import { cn } from "@/lib/utils"

export type ProductView = "grid" | "list"

/**
 * Grid or list, remembered per section in this browser (a convenience only:
 * storage may be blocked, so it falls back to grid).
 */
export function useProductView(key: string): [ProductView, (view: ProductView) => void] {
  const storageKey = `d2h:view:${key}`
  const [view, setView] = useState<ProductView>("grid")
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after hydration
      if (localStorage.getItem(storageKey) === "list") setView("list")
    } catch {}
  }, [storageKey])
  const choose = (next: ProductView) => {
    setView(next)
    try {
      localStorage.setItem(storageKey, next)
    } catch {}
  }
  return [view, choose]
}

/** Two-button Grid / List switch. */
export function ViewToggle({ view, onChange }: { view: ProductView; onChange: (view: ProductView) => void }) {
  return (
    <div role="group" aria-label="View" className="flex shrink-0 overflow-hidden rounded-md border border-border bg-card">
      {(
        [
          { value: "grid", icon: GridViewIcon, label: "Grid view" },
          { value: "list", icon: ListViewIcon, label: "List view" },
        ] as const
      ).map((option) => (
        <button
          key={option.value}
          type="button"
          aria-label={option.label}
          aria-pressed={view === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "flex size-8 items-center justify-center transition-colors",
            view === option.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <HugeiconsIcon icon={option.icon} strokeWidth={2} className="size-4" />
        </button>
      ))}
    </div>
  )
}
