"use client"

import { useEffect, useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"
import { getMyCartLines } from "@/lib/buyer/cart-actions"

/**
 * Which products are in the buyer's cart (base product lines), shared by
 * every listing card. Fetched once per page visit (the cart may have changed
 * on the product or cart page); cards update it as they add, step or remove,
 * so every card showing a product stays in sync.
 */
export type CartLine = { id: string; quantity: number }

let lines: Record<string, CartLine> = {}
let loadedFor: string | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setCartLine(productId: string, line: CartLine | null) {
  const next = { ...lines }
  if (line) next[productId] = line
  else delete next[productId]
  lines = next
  emit()
}

function loadFor(pathname: string) {
  if (loadedFor === pathname) return
  loadedFor = pathname
  getMyCartLines()
    .then((fetched) => {
      lines = fetched
      emit()
    })
    .catch(() => {
      loadedFor = null
    })
}

/** This product's cart line, or null when it isn't in the cart. */
export function useCartLine(productId: string): CartLine | null {
  const pathname = usePathname()
  useEffect(() => loadFor(pathname), [pathname])
  return useSyncExternalStore(
    subscribe,
    () => lines[productId] ?? null,
    () => null,
  )
}
