import { SENTRY_OPTIONS } from "@/lib/sentry-options"

// Browser error reports. The Sentry code is downloaded only when a DSN is set,
// and after the page starts, so it never slows the first paint.
if (SENTRY_OPTIONS.enabled) {
  void import("@sentry/nextjs").then((Sentry) => Sentry.init(SENTRY_OPTIONS))
}
