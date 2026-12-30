"use client"

import { useCredits } from "@/components/layout/storefront-data"

/** The small ₹ on the "Under ₹99" tiles; nothing in Dropship, whose prices are credits. */
export function RupeeSign() {
  return useCredits() ? null : <span className="text-[0.72em]">₹</span>
}

export function CreditsWord() {
  return useCredits() ? <span className="text-[9px] leading-none font-bold tracking-wide text-brand-800 md:text-xs">credits</span> : null
}
