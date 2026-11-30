"use client"

import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { cn } from "@/lib/utils"

export type Crumb = { label: string; href?: string }

/**
 * Page "Back" button (replaces the old "Home → Cart" trail). Goes back in
 * history like the product page's Back; opened directly (no history), it
 * goes to the parent crumb instead. Search engines still get the trail from
 * each page's BreadcrumbList JSON-LD.
 */
export function Breadcrumbs({ items, desktopOnly = false }: { items: Crumb[]; desktopOnly?: boolean }) {
  const parent = items.slice(0, -1).findLast((item) => item.href)?.href ?? "/"
  return (
    <nav aria-label="Back" className={cn("mb-3", desktopOnly && "hidden lg:block")}>
      <Link
        href={parent}
        onClick={(e) => {
          if (window.history.length <= 1) return
          e.preventDefault()
          window.history.back()
        }}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary/80 hover:underline"
      >
        <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
        Back
      </Link>
    </nav>
  )
}
