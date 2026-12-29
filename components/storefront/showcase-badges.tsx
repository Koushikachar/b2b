import { HugeiconsIcon } from "@hugeicons/react"
import { CrownIcon, FireIcon } from "@hugeicons/core-free-icons"
import { cn } from "@/lib/utils"

type Flags = { is_winning?: boolean | null; is_hot_selling?: boolean | null }

// Same colours as the home showcase tiles (lib/showcase.ts): orange for
// Winning, red for Hot Selling.
const BADGES = [
  { flag: "is_winning", icon: CrownIcon, short: "Winning", long: "Winning Product", tone: "bg-primary" },
  { flag: "is_hot_selling", icon: FireIcon, short: "Hot Selling", long: "Hot Selling", tone: "bg-destructive" },
] as const

export function hasShowcaseBadge(product: Flags): boolean {
  return Boolean(product.is_winning || product.is_hot_selling)
}

/**
 * "Winning" / "Hot Selling" badges for a product in those showcases (both when
 * in both), side by side. "sm": product cards; "lg": the product page, beside
 * the title. `iconOnPhone`: crown / fire squares on phones, icon and word from
 * sm up; screen readers always get the word.
 */
export function ShowcaseBadges({
  product,
  size = "sm",
  iconOnPhone = false,
  className,
}: {
  product: Flags
  size?: "sm" | "lg"
  iconOnPhone?: boolean
  className?: string
}) {
  const shown = BADGES.filter((badge) => product[badge.flag])
  if (shown.length === 0) return null
  return (
    <span className={cn("flex flex-wrap items-start gap-1", className)}>
      {shown.map((badge) => (
        <span
          key={badge.flag}
          title={iconOnPhone ? badge.short : undefined}
          className={cn(
            "inline-flex items-center rounded-sm leading-none font-bold whitespace-nowrap text-white shadow-xs",
            badge.tone,
            iconOnPhone ? "size-5 justify-center sm:size-auto sm:gap-1 sm:px-1.5 sm:py-1 sm:text-micro" : "gap-1",
            iconOnPhone ? null : size === "sm" ? "px-1.5 py-1 text-micro" : "px-2 py-1.5 text-sm",
          )}
        >
          <HugeiconsIcon
            icon={badge.icon}
            strokeWidth={2.2}
            aria-hidden
            className={size === "sm" ? "size-3" : "size-4"}
          />
          <span className={iconOnPhone ? "sr-only sm:not-sr-only" : undefined}>{size === "sm" ? badge.short : badge.long}</span>
        </span>
      ))}
    </span>
  )
}
