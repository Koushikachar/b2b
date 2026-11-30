"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { isSignedInOnlyPath, LOGIN_PATH } from "@/lib/auth/paths"

/**
 * After logout, Back can show a signed-in page (account, orders, cart…) from
 * the router cache or the browser's back-forward cache, with the previous
 * person's details still on it. Pages are protected on the server; this only
 * stops that stale copy from showing: on those paths, with no session, go to
 * login with a full load (which drops every cached signed-in page).
 */
export function SignedOutRedirect() {
  const pathname = usePathname()

  useEffect(() => {
    if (!isSignedInOnlyPath(pathname)) return
    let cancelled = false
    const leaveIfSignedOut = async () => {
      const { data } = await createClient().auth.getSession()
      if (cancelled || data.session) return
      const next = `${window.location.pathname}${window.location.search}`
      window.location.replace(`${LOGIN_PATH}?next=${encodeURIComponent(next)}`)
    }
    void leaveIfSignedOut()
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) void leaveIfSignedOut()
    }
    window.addEventListener("pageshow", onPageShow)
    return () => {
      cancelled = true
      window.removeEventListener("pageshow", onPageShow)
    }
  }, [pathname])

  return null
}
