import Image from "next/image"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon, CrownIcon, FireIcon } from "@hugeicons/core-free-icons"
import { publicTransformedImageUrl } from "@/lib/storage"
import {
  PROMO_EVENT_THEMES,
  type PromoCollectionConfig,
  type PromoEvent,
} from "@/lib/promotions"
import { ProductImage } from "@/components/storefront/product-image"
import type { ProductCardData } from "@/components/storefront/product-card"
import { SHOWCASES } from "@/lib/showcase"
import { CreditsWord, RupeeSign } from "@/components/storefront/shop-currency"

import { ShowcaseItems } from "@/components/storefront/showcase-items"
import { PromoSlider } from "@/shops/select/promo-slider"

function thumbUrl(product: ProductCardData, size = 480): string | null {
  const first = product.images?.length
    ? [...product.images].sort((a, b) => a.sort - b.sort)[0]
    : null
  return first
    ? publicTransformedImageUrl("product_images", first.path, {
        width: size,
        height: size,
        fit: "contain",
      })
    : null
}

/** A single tap takes buyers straight to the matching price band. */
export function PriceShortcut({ config, products }: {
  config: PromoCollectionConfig
  products: ProductCardData[]
}) {
  const photos = products.filter((product) => product.images?.length).slice(0, 2)
  return (
    <Link href={config.href} prefetch={false} aria-label={config.title}
      className="group relative mx-auto flex aspect-square w-full max-w-20 items-center justify-center rounded-full border border-brand-200 bg-brand-50 text-brand-navy shadow-xs before:absolute before:inset-[3px] before:rounded-full before:border before:border-dashed before:border-brand-300 md:before:hidden outline-offset-2 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring md:aspect-auto md:h-20 md:max-w-none md:justify-between md:overflow-hidden md:rounded-xl md:border md:px-4">
      <span className="flex flex-col items-center gap-0.5 md:items-start">
        <span className="text-[10px] font-bold uppercase tracking-widest text-brand-800 md:text-xs">Under</span>
        <span className="text-[clamp(1.25rem,6vw,1.65rem)] leading-none font-black tracking-tight md:text-3xl">
          <RupeeSign />{config.id.slice(6)}
        </span>
        <CreditsWord />
      </span>
      <span aria-hidden className="hidden items-center md:flex">
        <span className="mr-3 hidden h-12 items-center gap-1 border-l border-dashed border-brand-300 pl-5 lg:flex">
          {photos.map((product, i) => (
            <span key={product.id}
              className={`relative size-12 overflow-hidden rounded-lg border-2 border-white bg-white shadow-sm motion-safe:transition-transform xl:size-14 ${i ? "-ml-5 rotate-6 group-hover:rotate-12" : "-rotate-6 group-hover:-rotate-12"}`}>
              <ProductImage src={thumbUrl(product, 128)} alt="" sizes="56px" />
            </span>
          ))}
        </span>
        <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2.5} className="size-5" />
      </span>
    </Link>
  )
}

export function PromoCollectionCard({ config, products, shop, priority = false }: {
  config: PromoCollectionConfig
  products: ProductCardData[]
  shop: "d2h-select" | "dropshopping"
  priority?: boolean
}) {
  const winning = config.id === "winning"
  const icon = winning ? CrownIcon : FireIcon
  return (
    <section aria-labelledby={`promo-${config.id}`}
      className={`min-w-0 overflow-hidden rounded-xl border border-brand-200 bg-card shadow-sm`}>
      <Link href={config.href} aria-label={config.ctaLabel}
        className={`group relative isolate flex min-h-14 items-center gap-2 overflow-hidden px-3 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-4 md:min-h-16 md:gap-2.5 md:px-4 bg-linear-to-br text-white ${SHOWCASES[winning ? "winning" : "hot-selling"].tile}`}>
        <div aria-hidden className="absolute inset-y-0 right-8 -z-10 flex -skew-x-[26deg] gap-2 text-white/10">
          <span className="w-2 bg-current" /><span className="w-5 bg-current" /><span className="w-24 bg-current" />
        </div>
        <HugeiconsIcon icon={icon} aria-hidden strokeWidth={1.8}
          className="size-7 shrink-0 -rotate-12 md:size-8" />
        <h2 id={`promo-${config.id}`} className="text-[15px] leading-tight font-extrabold tracking-tight min-[360px]:text-lg sm:text-xl">
          {config.title}
        </h2>
        <span className="ml-auto flex shrink-0 items-center gap-1 text-xs font-semibold group-hover:underline sm:text-sm">
          View all <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2.5} className="size-4" />
        </span>
      </Link>
      {!products.length ? (
        <p className="px-4 py-8 text-sm text-muted-foreground">New deals are on the way.</p>
      ) : (
        <PromoSlider label={config.title}>
          <ShowcaseItems kind={winning ? "winning" : "hot-selling"} initial={products} layout="select" shop={shop} priority={priority} />
        </PromoSlider>
      )}
    </section>
  )
}

/** Festival event slide (e.g. Light a Diya) — the whole card is the CTA. */
export function PromoEventCard({ event }: { event: PromoEvent }) {
  const theme = PROMO_EVENT_THEMES[event.theme]
  return (
    <Link
      href={`/events/${event.key}`}
      className="mx-auto block w-full max-w-[320px] press group relative overflow-hidden rounded-xl border border-brand-100 bg-brand-50 shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Image
        src={theme.cardImage}
        alt={`${event.title} — ${theme.tagline(event.maxReward)}. ${theme.ctaLabel}`}
        width={theme.cardImageWidth}
        height={theme.cardImageHeight}
        sizes="(min-width: 640px) 320px, 84vw"
        className="h-full w-full object-cover object-top"
      />
    </Link>
  )
}
