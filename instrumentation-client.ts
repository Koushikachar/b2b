import { SENTRY_OPTIONS } from "@/lib/sentry-options"

// Browser error reports. Sentry's code (about 120 KB) kept slow phones busy on
// every visit, so it is downloaded at the first error; that one is then sent.
if (SENTRY_OPTIONS.enabled) {
  const early: unknown[] = []
  const collect = (event: ErrorEvent | PromiseRejectionEvent) => {
    early.push("reason" in event ? event.reason : (event.error ?? event.message))
    if (early.length > 1) return
    void import("@sentry/nextjs").then(({ init, captureException }) => {
      window.removeEventListener("error", collect)
      window.removeEventListener("unhandledrejection", collect)
      init(SENTRY_OPTIONS)
      early.forEach((error) => captureException(error))
    })
  }
  window.addEventListener("error", collect)
  window.addEventListener("unhandledrejection", collect)
}
