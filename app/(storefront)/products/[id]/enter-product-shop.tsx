"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useSearchShop } from "@/components/layout/storefront-data"
import { enterShop } from "@/lib/buyer/shop-actions"

/** A product opened from outside its shop brings the visitor into that shop: its search, cart and help. */
export function EnterProductShop({ shop }: { shop: string }) {
  const current = useSearchShop()
  const router = useRouter()
  useEffect(() => {
    if (current === shop) return
    void enterShop(shop).then((entered) => {
      if (entered) router.refresh()
    })
  }, [current, shop, router])
  return null
}
