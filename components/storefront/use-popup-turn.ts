"use client"

import { useEffect, useRef } from "react"

const RETRY_MS = 3000
/** Quiet time after one popup before the next: never a queue of them. */
const GAP_MS = 60_000
let lastShown = -Infinity

/**
 * One popup at a time: calls `show` (true: it opened) once, `delay` ms after the page opens, but
 * waits while another dialog is open, one was shown in the last minute, or the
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
    const attempt = () => {
      const busy =
        performance.now() - lastShown < GAP_MS ||
        document.activeElement?.matches("input, textarea, [contenteditable]") ||
        document.querySelector('[role="dialog"], [role="alertdialog"]')
      if (busy) timer = setTimeout(attempt, RETRY_MS)
      else if (latest.current()) lastShown = performance.now()
    }
    timer = setTimeout(attempt, delay)
    return () => clearTimeout(timer)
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
