"use client"

import { useState, type ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Winning / Hot selling / Categories as tabs: only the chosen list shows.
 * Hidden lists stay mounted, so unsaved reordering survives a tab switch.
 */
export function ArrangeTabs({ tabs, initialId }: { initialId?: string; tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(initialId ?? tabs[0]?.id)
  return (
    <>
      <div role="tablist" aria-label="Home page sections" className="flex gap-1.5 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`panel-${tab.id}`}
            onClick={() => setActive(tab.id)}
            className={cn(
              "shrink-0 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
              active === tab.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card hover:border-primary hover:text-primary",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`} hidden={active !== tab.id}>
          {tab.content}
        </div>
      ))}
    </>
  )
}
