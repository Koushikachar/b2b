"use client"

import { useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"

/** Shows the dashboard's shop in the address (?shop=select), so a copied link opens the same shop (proxy.ts reads it). */
export function DashboardShopInUrl({ shop }: { shop: string }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  useEffect(() => {
    if (searchParams.get("shop") === shop) return
    const params = new URLSearchParams(searchParams)
    params.set("shop", shop)
    window.history.replaceState(null, "", `${pathname}?${params}`)
  }, [pathname, searchParams, shop])
  return null
}
