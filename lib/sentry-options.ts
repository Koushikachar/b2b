import type { BrowserOptions } from "@sentry/nextjs"

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN

/**
 * Error reports to Sentry, for the browser and the server. Off until
 * NEXT_PUBLIC_SENTRY_DSN is set. Only the error and where it happened are
 * sent: no user details, cookies, headers, request bodies (phone numbers,
 * OTP codes), query strings, database data or variable values.
 */
export const SENTRY_OPTIONS = {
  dsn,
  enabled: Boolean(dsn),
  // A sample of page loads for speed; errors are always reported.
  tracesSampleRate: 0.1,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
    genAI: { inputs: false, outputs: false },
    graphQL: { document: false, variables: false },
  },
} satisfies BrowserOptions
