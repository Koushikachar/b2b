"use client"

import { useEffect, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import Script from "next/script"

const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? ""
// Public by design: every visitor's browser receives it. Never records localhost.
const CLARITY_ID = process.env.NODE_ENV === "production" ? "100he0ocxre" : ""
// Seller and admin dashboards are never tracked or recorded.
const UNTRACKED = /^\/(supplier|admin)(\/|$)/
const untracked = () => typeof window !== "undefined" && UNTRACKED.test(window.location.pathname)
const STORAGE_KEY = "d2h:analytics-consent"
type Consent = "granted" | "denied" | null
type ClarityQueue = ((...args: unknown[]) => void) & { q?: unknown[][] }
type ClarityWindow = Window & { clarity?: ClarityQueue }

// Consent lives in localStorage; a tiny external store keeps every reader in
// sync and renders nothing on the server (no hydration mismatch).
const listeners = new Set<() => void>()
function readConsent(): Consent {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return value === "granted" || value === "denied" ? value : null
  } catch {
    return null
  }
}
function writeConsent(value: Exclude<Consent, null>) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // Storage blocked: the choice lasts for this page view only.
  }
  listeners.forEach((listener) => listener())
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Google Analytics and Microsoft Clarity, loaded only after the visitor accepts. Without
 * NEXT_PUBLIC_GA_ID and a Clarity project nothing renders: the site's own cookies (sign-in) are
 * strictly necessary and need no banner.
 */
export function AnalyticsConsent() {
  const consent = useSyncExternalStore(subscribe, readConsent, () => "denied" as Consent)
  const pathname = usePathname()

  // Clarity: recordings and heatmaps of what shoppers do. Loaded only after
  // "Accept". Clarity hides typed text itself, and data-clarity-mask hides
  // names, addresses and GST. Seller and admin pages: never started there, and
  // stopped for the rest of the visit when a shopper opens one.
  useEffect(() => {
    if (consent !== "granted" || !CLARITY_ID) return
    const w = window as ClarityWindow
    if (UNTRACKED.test(pathname ?? "")) {
      w.clarity?.("stop")
      return
    }
    if (w.clarity) return
    const queue: ClarityQueue = (...args) => void (queue.q ??= []).push(args)
    w.clarity = queue
    queue("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" })
    const script = document.createElement("script")
    script.async = true
    script.src = `https://www.clarity.ms/tag/${CLARITY_ID}`
    document.head.appendChild(script)
  }, [consent, pathname])

  if (!GA_ID && !CLARITY_ID) return null

  return (
    <>
      {consent === "granted" && GA_ID ? (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}',{anonymize_ip:true});`}
          </Script>
        </>
      ) : null}

      {consent === null ? (
        <div
          role="region"
          aria-live="polite"
          aria-label="Cookie consent"
          // Steps aside while a popup is open: on phones it would cover the popup's buttons.
          className="[body:has([role=dialog])_&]:hidden fixed inset-x-3 bottom-[calc(var(--bottom-nav-offset,0px)+0.75rem)] z-[60] mx-auto max-w-xl rounded-xl border border-border bg-card p-4 shadow-lg lg:bottom-4"
        >
          <p className="text-sm text-foreground">
            We use cookies to keep you signed in and, with your permission, to understand how the
            site is used. See our{" "}
            <Link href="/privacy" className="font-semibold text-primary underline-offset-2 hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => writeConsent("granted")}
              className="press h-10 flex-1 rounded-lg bg-primary text-sm font-bold text-primary-foreground hover:bg-brand-dark"
            >
              Accept analytics
            </button>
            <button
              type="button"
              onClick={() => writeConsent("denied")}
              className="press h-10 flex-1 rounded-lg border border-border bg-card text-sm font-semibold hover:bg-muted"
            >
              Only necessary
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}

type Purchase = {
  transaction_id: string
  value: number
  tax: number
  items: { item_id: string; item_name: string; price: number; quantity: number }[]
}

/** A buyer may return to a paid order more than once. GA4 also deduplicates by transaction_id. */
export function PaidOrderAnalytics({ purchase }: { purchase: Purchase }) {
  const consent = useSyncExternalStore(subscribe, readConsent, () => "denied" as Consent)
  useEffect(() => {
    if (!GA_ID || consent !== "granted" || untracked() || !purchase.items.length) return
    const key = "d2h:purchase:" + purchase.transaction_id
    const send = () => {
      const ga = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag
      if (!ga) return false
      try {
        if (localStorage.getItem(key)) return true
        ga("event", "purchase", { ...purchase, currency: "INR" })
        localStorage.setItem(key, "1")
      } catch {
        // Storage can be disabled in private browsing.
      }
      return true
    }
    if (send()) return
    let attempts = 0
    const timer = window.setInterval(() => {
      if (send() || ++attempts >= 20) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [consent, purchase])
  return null
}
