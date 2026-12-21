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
import { CardAddButton } from "@/components/storefront/card-add-button"
import { ProductImage } from "@/components/storefront/product-image"
import type { ProductCardData } from "@/components/storefront/product-card"
import { discountPercent } from "@/lib/format"

import { PromoSlider } from "./promo-slider"

function formatPrice(price: number): string {
  return `₹${price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
}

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

/** Price, then MRP struck through and the discount (same wording as product cards). */
function PriceTag({ product }: { product: ProductCardData }) {
  if (!product.pricing) {
    return <span className="text-xs font-medium text-muted-foreground">Price on request</span>
  }
  const price = product.pricing.customer_price
  const mrp = product.mrp ?? null
  const off = discountPercent(mrp, price)
  return (
    <span className="flex flex-wrap items-baseline gap-x-1.5 leading-tight tabular-nums">
      <span className="text-lg font-extrabold tracking-tight text-foreground">{formatPrice(price)}</span>
      {off > 0 && mrp != null ? (
        <>
          <span className="text-xs text-muted-foreground line-through">
            <span className="sr-only">MRP </span>
            {formatPrice(mrp)}
          </span>
          <span className="text-xs font-bold text-success">{off}% off</span>
        </>
      ) : null}
    </span>
  )
}

/** A single tap takes buyers straight to the matching price band. */
export function PriceShortcut({ config, products }: {
  config: PromoCollectionConfig
  products: ProductCardData[]
}) {
  const photos = products.filter((product) => product.images?.length).slice(0, 2)
  return (
    <Link href={config.href} aria-label={config.title}
      className="group relative mx-auto flex aspect-square w-full max-w-20 items-center justify-center rounded-full border border-brand-200 bg-brand-50 text-brand-navy shadow-xs before:absolute before:inset-[3px] before:rounded-full before:border before:border-dashed before:border-brand-300 md:before:hidden outline-offset-2 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring md:aspect-auto md:h-20 md:max-w-none md:justify-between md:overflow-hidden md:rounded-xl md:border md:px-4">
      <span className="flex flex-col items-center gap-0.5 md:items-start">
        <span className="text-[10px] font-bold uppercase tracking-widest text-brand-800 md:text-xs">Under</span>
        <span className="text-[clamp(1.25rem,6vw,1.65rem)] leading-none font-black tracking-tight md:text-3xl">
          <span className="text-[0.72em]">{"\u20b9"}</span>{config.id.slice(6)}
        </span>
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

export function PromoCollectionCard({ config, products, priority = false }: {
  config: PromoCollectionConfig
  products: ProductCardData[]
  priority?: boolean
}) {
  const winning = config.id === "winning"
  const icon = winning ? CrownIcon : FireIcon
  return (
    <section aria-labelledby={`promo-${config.id}`}
      className={`min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm ${winning ? "border-brand-navy/20" : "border-brand-200"}`}>
      <Link href={config.href} aria-label={config.ctaLabel}
        className={`group relative isolate flex min-h-14 items-center gap-2 overflow-hidden px-3 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-4 md:min-h-16 md:gap-2.5 md:px-4 ${winning ? "bg-brand-navy text-white" : "bg-brand-400 text-brand-navy"}`}>
        <div aria-hidden className="absolute inset-y-0 right-8 -z-10 flex -skew-x-[26deg] gap-2 text-white/10">
          <span className="w-2 bg-current" /><span className="w-5 bg-current" /><span className="w-24 bg-current" />
        </div>
        <HugeiconsIcon icon={icon} aria-hidden strokeWidth={1.8}
          className={`size-7 shrink-0 -rotate-12 md:size-8 ${winning ? "text-brand-amber" : "text-brand-navy"}`} />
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
          {products.slice(0, 4).map((product, index) => (
            <article key={product.id} data-slide className="flex w-[calc(50%_-_0.375rem)] shrink-0 snap-start flex-col gap-1.5">
              <Link href={`/products/${product.id}`} className="group flex flex-1 flex-col gap-1">
                <span className="relative mb-1 block aspect-square overflow-hidden rounded-lg bg-white ring-1 ring-border sm:aspect-[4/3]">
                  <ProductImage src={thumbUrl(product)} alt="" sizes="(min-width: 1024px) 280px, (min-width: 768px) 22vw, 44vw" priority={priority && index === 0} />
                </span>
                <span className="line-clamp-2 min-h-9 text-sm leading-[18px] font-semibold break-words group-hover:underline">{product.title}</span>
                <PriceTag product={product} />
              </Link>
              <span className="mb-0.5 text-xs text-muted-foreground">MOQ {product.moq} {product.moq === 1 && product.unit === "pcs" ? "piece" : product.unit}</span>
              <CardAddButton productId={product.id} moq={product.moq} outOfStock={product.is_out_of_stock} />
            </article>
          ))}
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
