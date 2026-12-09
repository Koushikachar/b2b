import { COMPANY } from "@/lib/company"
import { Geist_Mono } from "next/font/google"
import localFont from "next/font/local"
import type { Metadata, Viewport } from "next"

import "./globals.css"
import { Toaster } from "@/components/ui/toast"
import { cn } from "@/lib/utils"
import { SITE_NAME, SITE_URL } from "@/lib/site"
import { serializeJsonLd } from "@/lib/json-ld"
import { siteJsonLd } from "@/lib/seo"
import { AnalyticsConsent } from "@/components/layout/analytics-consent"
import { NavigationProgress } from "@/components/layout/navigation-progress"
import { SignedOutRedirect } from "@/components/auth/signed-out-redirect"
import { Suspense } from "react"

// Organization + WebSite schema (knowledge panel, entity for AI engines, site search).
const SITE_JSON_LD = siteJsonLd(SITE_URL)

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: `${SITE_NAME} – ${COMPANY.tagline}`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Direct2Hub is India's all-in-one ecommerce enablement platform. Source winning products, get GST invoices and 5–7 day delivery, and grow your online store.",
  category: "shopping",
  openGraph: {
    siteName: SITE_NAME,
    type: "website",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image" },
  // Google Search Console ownership check (HTML tag method): only the content value.
  ...(process.env.GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } }
    : {}),
  formatDetection: { telephone: false },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FF6A00",
}

// One variable file (weights 400–700, 42 KB) instead of four static ones
// (139 KB): same Inter 4.001 glyphs, characters (incl. ₹ and arrows) and
// features, subset from the full Inter[opsz,wght] source with opsz pinned at 14.
// All four were preloaded, so this is ~97 KB less before the first paint.
const inter = localFont({
  src: [
    {
      path: "../public/fonts/Inter-Variable.woff2",
      weight: "400 700",
      style: "normal",
    },
  ],
  variable: "--font-sans",
  display: "swap",
  preload: true,
})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  // Only used on order/payment and dashboard screens; don't preload it on
  // the storefront's first paint.
  preload: false,
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en-IN"
      className={cn(
        "light",
        "antialiased",
        fontMono.variable,
        "font-sans",
        inter.variable
      )}
    >
      {/* Browser extensions (e.g. ColorZilla's `cz-shortcut-listen`) add
          attributes to <body> before hydration. This only silences attribute
          mismatches on <body> itself, not on anything rendered inside it. */}
      <body suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(SITE_JSON_LD) }}
        />
        {/* prefers-reduced-motion (apple-design §14): each motion component
            sets MotionConfig reducedMotion="user" itself, so the motion library
            stays off pages that don't animate (PageSpeed, home page). */}
        <Suspense fallback={null}>
          <NavigationProgress />
          <SignedOutRedirect />
        </Suspense>
        {children}
        <Toaster />
        <AnalyticsConsent />
      </body>
    </html>
  )
}
