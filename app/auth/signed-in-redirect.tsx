"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

/**
 * Login and code pages: if the visitor is already signed in, move on to
 * `next`. The proxy handles a fresh request, but Back shows these pages from
 * the router cache or the browser's back-forward cache without asking the
 * server, so the check runs here too (on mount and on a bfcache restore).
 * Replace, not push, so Back doesn't bounce between the two pages.
 */
export function SignedInRedirect({ next }: { next: string }) {
  const router = useRouter()

  useEffect(() => {
    let cancelled = false
    const goIfSignedIn = async (fromBfcache: boolean) => {
      const { data } = await createClient().auth.getSession()
      if (cancelled || !data.session) return
      if (fromBfcache) window.location.replace(next)
      else router.replace(next)
    }
    void goIfSignedIn(false)
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) void goIfSignedIn(true)
    }
    window.addEventListener("pageshow", onPageShow)
    return () => {
      cancelled = true
      window.removeEventListener("pageshow", onPageShow)
    }
  }, [next, router])

  return null
}
