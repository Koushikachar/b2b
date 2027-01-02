"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { toast } from "@/components/ui/toast"
import { shopForPath, type ShopSlug } from "@/shops/shared/slugs"
import { cn } from "@/lib/utils"

type StoreTab = {
  id: string
  /** The shop it opens; none for a brand without a shop yet. */
  slug?: ShopSlug
  /** Short brand name on the card ("Core"); `fullName` is for screen readers. */
  name: string
  fullName: string
  /** Brand icon in public/stores: the 64px-tall copy (2x the 28–32px display). */
  icon: { src: string; width: number }
  /** null = not open yet ("Soon"). */
  href: string | null
  /** Still open, closing soon. */
  closing?: boolean
}

/** The store brands inside Direct2Hub. A closed shop shows "Soon". */
const STORE_TABS: StoreTab[] = [
  { id: "core", slug: "d2h-core", name: "Core", fullName: "Direct2Hub Core", icon: { src: "/stores/store-core-64.webp", width: 59 }, href: "/core", closing: true },
  { id: "select", slug: "d2h-select", name: "Select", fullName: "Direct2Hub Select", icon: { src: "/stores/store-select-64.webp", width: 90 }, href: "/select" },
  { id: "package", slug: "ecom-package", name: "Package", fullName: "Direct2Hub Package", icon: { src: "/stores/store-package-64.webp", width: 62 }, href: "/package" },
  { id: "dropship", slug: "dropshopping", name: "Dropship", fullName: "Direct2Hub Dropship", icon: { src: "/stores/store-dropship-64.webp", width: 95 }, href: "/dropship" },
]

function isActiveTab(tab: StoreTab, pathname: string): boolean {
  return tab.slug !== undefined && shopForPath(pathname) === tab.slug && !pathname.startsWith("/stores/")
}

// Frosted card, brand icon over the name. Motion and the active gradient border
// live in globals.css (.store-tab*). Staggered rise-in by position.
const CARD =
  "store-tab flex h-full w-full flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2.5 sm:gap-1.5 sm:py-3 lg:gap-1 lg:py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
const RISE_DELAY = ["0.05s", "0.15s", "0.25s", "0.35s"]

function CardBody({ tab, soon }: { tab: StoreTab; soon: boolean }) {
  return (
    <>
      <Image
        src={tab.icon.src}
        alt=""
        aria-hidden
        width={tab.icon.width}
        height={64}
        // Eager but low: small icons, kept from competing with the LCP banner.
        loading="eager"
        fetchPriority="low"
        unoptimized
        className="store-tab-icon h-7 w-auto shrink-0 sm:h-8 lg:h-7"
      />
      <span
        className={cn(
          "w-full truncate text-center text-sm leading-tight font-extrabold tracking-tight sm:text-base",
          soon ? "text-foreground/70" : "text-foreground",
        )}
      >
        {tab.name}
      </span>
      {soon || tab.closing ? (
        <span className="store-tab-badge top-1.5 right-1.5 rounded-md border border-border bg-card px-1 text-[10px] font-bold tracking-wide text-foreground/70 uppercase shadow-xs">
          {soon ? "Soon" : "Closing"}
        </span>
      ) : null}
    </>
  )
}

/** Store brand switcher shown above every storefront page. */
export function StoreTabs({ selectOpen = true, packageOpen = false, dropshipOpen = false }: { selectOpen?: boolean; packageOpen?: boolean; dropshipOpen?: boolean }) {
  const pathname = usePathname() ?? "/"
  return (
    <nav aria-label="Stores inside Direct2Hub" className="store-tabs border-b border-border">
      <span aria-hidden className="store-tabs-blob -top-40 left-[5%] size-80 text-brand-200" />
      <span aria-hidden className="store-tabs-blob -bottom-36 left-[45%] size-64 text-brand-100" />
      <span aria-hidden className="store-tabs-blob -top-32 right-[4%] size-56 text-brand-300" />
      <ul className="mx-auto grid w-full max-w-7xl grid-cols-4 gap-2 px-4 py-2.5 sm:gap-3 sm:py-3">
        {STORE_TABS.map((shownTab, i) => {
          // A shop in testing: "Soon" for everyone but its preview accounts.
          const tab = (shownTab.id === "select" && !selectOpen) || (shownTab.id === "package" && !packageOpen) || (shownTab.id === "dropship" && !dropshipOpen) ? { ...shownTab, href: null } : shownTab
          const active = isActiveTab(tab, pathname)
          // Rise-in stagger (one-off; nothing animates while idle).
          const style = { animationDelay: RISE_DELAY[i] } as React.CSSProperties
          return (
            <li key={tab.id} className="min-w-0">
              {tab.href ? (
                <Link
                  href={tab.href}
                  prefetch={false}
                  aria-label={tab.closing ? `${tab.fullName}, closing soon` : tab.fullName}
                  aria-current={active ? "page" : undefined}
                  data-active={active}
                  style={style}
                  className={cn(CARD, "press")}
                >
                  <CardBody tab={tab} soon={false} />
                </Link>
              ) : (
                <button
                  type="button"
                  aria-label={`${tab.fullName}, coming soon`}
                  style={style}
                  className={cn(CARD, "press")}
                  onClick={() => toast.add({ title: `${tab.fullName} is coming soon` })}
                >
                  <CardBody tab={tab} soon />
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
