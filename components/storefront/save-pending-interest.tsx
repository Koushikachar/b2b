"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { toast } from "@/components/ui/toast"
import { saveShopInterest } from "@/lib/buyer/shop-actions"

const KEY = "d2h:sells-pending"
type Pending = { shop: string; choices: string[]; other?: string }

/** A guest chose their categories: kept in this browser until they have signed in. */
export function keepInterest(pending: Pending) {
  try {
    localStorage.setItem(KEY, JSON.stringify(pending))
  } catch {
    // Storage blocked: they are asked again after signing in.
  }
}

/** Signed-in visitors: saves what they chose just before signing in. */
export function SavePendingInterest() {
  const router = useRouter()
  useEffect(() => {
    let pending: Pending
    try {
      const saved = localStorage.getItem(KEY)
      if (!saved) return
      // Removed first: a second tab or a repeat run must not save it twice.
      localStorage.removeItem(KEY)
      pending = JSON.parse(saved)
    } catch {
      return
    }
    void saveShopInterest(pending as Parameters<typeof saveShopInterest>[0])
      .then((result) => {
        if (!result.ok) return
        toast.add({ type: "success", title: "Thank you", description: "We will show you these products first." })
        // The question is answered: the page stops asking and recommends what they chose.
        router.refresh()
      })
      .catch(() => keepInterest(pending))
  }, [router])
  return null
}
