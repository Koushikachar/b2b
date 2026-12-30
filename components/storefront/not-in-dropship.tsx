"use client"

import type { ReactNode } from "react"
import { useCredits } from "@/components/layout/storefront-data"

/** Winning and Hot Selling are lists of Core and Select; Dropship has none. */
export function NotInDropship({ children }: { children: ReactNode }) {
  return useCredits() ? null : children
}
