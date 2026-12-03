"use client"

import { useEffect, useRef } from "react"

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

/**
 * Cloudflare's "are you human" check for anything that sends a login code.
 * Renders nothing until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set; Supabase checks
 * the token itself (Auth → Attack Protection), so direct calls are covered too.
 * A token works once: change `resetKey` after each try to get a new one.
 */
export function Turnstile({ onToken, resetKey }: { onToken: (token: string) => void; resetKey?: unknown }) {
  const box = useRef<HTMLDivElement>(null)
  const callback = useRef(onToken)
  useEffect(() => {
    callback.current = onToken
  })

  useEffect(() => {
    const el = box.current
    if (!SITE_KEY || !el) return
    let id: string | undefined
    const render = () => {
      if (!window.turnstile || id !== undefined) return
      id = window.turnstile.render(el, {
        sitekey: SITE_KEY,
        callback: (token: string) => callback.current(token),
        "expired-callback": () => callback.current(""),
        "error-callback": () => callback.current(""),
      })
    }
    callback.current("")
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`)
    if (!script) {
      script = document.createElement("script")
      script.src = SCRIPT
      script.async = true
      document.head.appendChild(script)
    }
    render()
    script.addEventListener("load", render)
    return () => {
      script.removeEventListener("load", render)
      if (id !== undefined) window.turnstile?.remove(id)
    }
  }, [resetKey])

  return SITE_KEY ? <div ref={box} /> : null
}

export const TURNSTILE_ON = Boolean(SITE_KEY)
