import Image from "next/image"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRightDoubleIcon } from "@hugeicons/core-free-icons"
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

/** Slide width: one card + a peek of the next on phones, fixed on desktop. */
export const SLIDE_CLASS =
  "relative flex w-[84vw] max-w-[340px] shrink-0 snap-start flex-col sm:w-[320px]"

function formatPrice(price: number): string {
  return `₹${price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
}

function thumbUrl(product: ProductCardData): string | null {
  const first = product.images?.length
    ? [...product.images].sort((a, b) => a.sort - b.sort)[0]
    : null
  return first
    ? publicTransformedImageUrl("product_images", first.path, {
        width: 160,
        height: 160,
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
      <span className="text-base font-extrabold tracking-tight text-primary">{formatPrice(price)}</span>
      {off > 0 && mrp != null ? (
        <>
          <span className="text-xs text-muted-foreground line-through">
            <span className="sr-only">MRP </span>
            {formatPrice(mrp)}
          </span>
          <span className="text-xs font-semibold text-success">{off}% off</span>
        </>
      ) : null}
    </span>
  )
}

/**
 * One deal row: picture, name and price, with ADD (and the MOQ under it) on
 * the right where the thumb reaches. Two text lines keep the row short.
 */
function PromoProductRow({
  product,
  priority,
}: {
  product: ProductCardData
  priority: boolean
}) {
  return (
    <li className="flex items-center gap-2.5 py-2">
      <Link href={`/products/${product.id}`} className="press flex min-w-0 flex-1 items-center gap-2.5">
        <span className="relative size-14 shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-border">
          <ProductImage src={thumbUrl(product)} alt={product.title} sizes="56px" priority={priority} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-[13px] leading-4 font-semibold break-words text-foreground">
            {product.title}
          </span>
          <PriceTag product={product} />
        </span>
      </Link>
      <span className="flex shrink-0 flex-col items-center gap-0.5">
        <CardAddButton productId={product.id} moq={product.moq} compact outOfStock={product.is_out_of_stock} />
        <span className="text-[10px] leading-none text-muted-foreground">MOQ {product.moq}</span>
      </span>
    </li>
  )
}

function SeeAllButton({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="press flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-bold whitespace-nowrap text-primary-foreground shadow-sm hover:bg-brand-dark focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      <span className="truncate">{label}</span>
      <HugeiconsIcon icon={ArrowRightDoubleIcon} strokeWidth={2.4} className="size-4 shrink-0" />
    </Link>
  )
}

/**
 * Winning / Hot selling / Under ₹X card on the Select home: the banner, then
 * the deals straight on one white card (no card inside a card), sized to its
 * own content rather than stretched to the tallest slide.
 */
export function PromoCollectionCard({
  config,
  products,
  priority = false,
}: {
  config: PromoCollectionConfig
  products: ProductCardData[]
  priority?: boolean
}) {
  return (
    <section
      data-slide
      aria-labelledby={`promo-${config.id}`}
      className={`${SLIDE_CLASS} self-start overflow-hidden rounded-xl border border-brand-100 bg-card shadow-sm`}
    >
      <h3 id={`promo-${config.id}`} className="sr-only">
        {config.title}
      </h3>
      <Link href={config.href} className="block bg-brand-50" tabIndex={-1} aria-hidden>
        <Image
          src={config.banner}
          alt=""
          width={config.bannerWidth}
          height={config.bannerHeight}
          priority={priority}
          sizes="(min-width: 640px) 320px, 84vw"
          className={`h-[84px] w-full object-left ${config.bannerFit === "contain" ? "object-contain [mask-image:linear-gradient(to_right,black_55%,transparent_70%)]" : "object-cover"}`}
        />
      </Link>
      <div className="flex flex-col px-3 pb-3">
        {products.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">New deals are on the way.</p>
        ) : (
          <ul className="mb-2 divide-y divide-border">
            {products.slice(0, 4).map((product, index) => (
              <PromoProductRow key={product.id} product={product} priority={priority && index < 2} />
            ))}
          </ul>
        )}
        <SeeAllButton href={config.href} label={config.ctaLabel} />
      </div>
    </section>
  )
}

/** Festival event slide (e.g. Light a Diya) — the whole card is the CTA. */
export function PromoEventCard({ event }: { event: PromoEvent }) {
  const theme = PROMO_EVENT_THEMES[event.theme]
  return (
    <Link
      data-slide
      href={`/events/${event.key}`}
      className={`${SLIDE_CLASS} press group relative overflow-hidden rounded-xl border border-brand-100 bg-brand-50 shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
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
