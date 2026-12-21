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
import { SectionHeader } from "./section-header"
import { ProductImage } from "@/components/storefront/product-image"
import { ProductCard, type ProductCardData } from "@/components/storefront/product-card"

import { PromoSlider } from "./promo-slider"

function thumbUrl(product: ProductCardData): string | null {
  const first = product.images?.length
    ? [...product.images].sort((a, b) => a.sort - b.sort)[0]
    : null
  return first
    ? publicTransformedImageUrl("product_images", first.path, {
        width: 112,
        height: 112,
        fit: "contain",
      })
    : null
}

export function PriceShortcut({ config, products }: {
  config: PromoCollectionConfig
  products: ProductCardData[]
}) {
  const sample = products.find((product) => product.images?.length)
  return (
    <Link
      href={config.href}
      aria-label={config.title}
      className="press group mx-auto flex aspect-square w-full max-w-20 items-center justify-center rounded-full border border-brand-200 bg-brand-50 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring md:aspect-auto md:h-20 md:max-w-none md:justify-start md:gap-3 md:rounded-lg md:border-border md:bg-card md:px-3 md:hover:bg-brand-50"
    >
      {sample && (
        <span className="relative hidden size-12 shrink-0 overflow-hidden rounded-md lg:block">
          <ProductImage src={thumbUrl(sample)} alt="" sizes="48px" />
        </span>
      )}
      <span className="flex flex-col items-center md:items-start lg:flex-row lg:items-baseline lg:gap-1.5">
        <span className="text-xs leading-4 font-medium text-foreground md:text-sm">Under</span>
        <span className="text-xl leading-6 font-bold tracking-tight text-brand-700 md:text-2xl">
          {config.title.replace(/^Under /, "")}
        </span>
      </span>
      <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden
        className="ml-auto hidden size-4 shrink-0 text-muted-foreground group-hover:text-primary md:block" />
    </Link>
  )
}

export function PromoCollectionCard({ config, products, priority = false }: {
  config: PromoCollectionConfig
  products: ProductCardData[]
  priority?: boolean
}) {
  return (
    <section aria-label={config.title} className="min-w-0">
      <SectionHeader
        title={config.title}
        actionLabel="View all"
        actionHref={config.href}
        icon={<HugeiconsIcon icon={config.id === "winning" ? CrownIcon : FireIcon} strokeWidth={2} className="size-5" />}
      />
      {products.length ? (
        <PromoSlider label={config.title}>
          {products.slice(0, 4).map((product, index) => (
            <div key={product.id} data-slide className="min-w-0 snap-start">
              <ProductCard
                product={product}
                featured
                sizes="(min-width: 1280px) 300px, (min-width: 768px) 24vw, 46vw"
                priority={priority && index === 0}
              />
            </div>
          ))}
        </PromoSlider>
      ) : (
        <p className="py-6 text-sm text-muted-foreground">New deals are on the way.</p>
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
