"use client"

import { createContext, useContext, type ReactNode } from "react"

import { formatMoney } from "@/lib/format"
import { CREDIT_SHOP, type ShopSlug } from "@/shops/shared/slugs"

export const SearchShopContext = createContext<ShopSlug>("d2h-core")
export function useSearchShop() {
  return useContext(SearchShopContext)
}

/** The shop being browsed sells for credits, not rupees (Dropship). */
export function useCredits(): boolean {
  return useSearchShop() === CREDIT_SHOP
}

/** A price of the shop being browsed. */
export function Money({ value }: { value: number }) {
  return formatMoney(value, useCredits())
}

export type StorefrontCategory = {
  id: string
  name: string
  slug: string
}

const StorefrontDataContext = createContext<StorefrontCategory[]>([])

export function StorefrontDataProvider({
  categories,
  children,
}: {
  categories: StorefrontCategory[]
  children: ReactNode
}) {
  return (
    <StorefrontDataContext.Provider value={categories}>
      {children}
    </StorefrontDataContext.Provider>
  )
}

export function useStorefrontCategories() {
  return useContext(StorefrontDataContext)
}
