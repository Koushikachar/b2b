"use client"

import { useEffect, useRef } from "react"

/** Never in the way of signing in, paying or looking up an order. */
export const QUIET_PAGES = /^\/(auth|cart|checkout|orders|account)(\/|$)/

const RETRY_MS = 3000
/** Quiet time after one popup before the next: never a queue of them. */
const GAP_MS = 60_000
let lastShown = -Infinity

// The visitor's first scroll, tap or key press in this tab. Until then the page
// is still loading for them: a popup would cover it (Google marks that down)
// and its blur keeps slow phones busy.
const FIRST_USE = ["scroll", "pointerdown", "keydown"] as const
let used: Promise<void> | undefined
const firstUse = () =>
  (used ??= new Promise((resolve) => {
    const done = () => {
      FIRST_USE.forEach((type) => window.removeEventListener(type, done))
      resolve()
    }
    FIRST_USE.forEach((type) => window.addEventListener(type, done, { passive: true }))
  }))

/**
 * One popup at a time: calls `show` (true: it opened) once, `delay` ms after the
 * visitor starts using the page, but waits while another dialog is open, one was shown in the last minute, or the
 * visitor is typing.
 */
export function usePopupTurn(delay: number, show: () => boolean, enabled = true) {
  const latest = useRef(show)
  useEffect(() => {
    latest.current = show
  })
  useEffect(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setTimeout>
    let gone = false
    const attempt = () => {
      const busy =
        performance.now() - lastShown < GAP_MS ||
        document.activeElement?.matches("input, textarea, [contenteditable]") ||
        document.querySelector('[role="dialog"], [role="alertdialog"]')
      if (busy) timer = setTimeout(attempt, RETRY_MS)
      else if (latest.current()) lastShown = performance.now()
    }
    void firstUse().then(() => {
      if (!gone) timer = setTimeout(attempt, delay)
    })
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [delay, enabled])
}

/** True once per browser session for this key; also true when storage is blocked. */
export function firstTimeThisSession(key: string): boolean {
  try {
    if (sessionStorage.getItem(key)) return false
    sessionStorage.setItem(key, "1")
  } catch {
    // Storage blocked (private mode): show it for this page view.
  }
  return true
}
