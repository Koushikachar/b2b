"use client"

import { ShopLink } from "@/components/storefront/shop-link"
import { useEffect, useRef, useState } from "react"
import { CarouselItem } from "@/components/ui/carousel"
import { SELECT_ROW_FIRST, SHOWCASE_BATCH, type ShowcaseKind } from "@/lib/showcase"
import { publicTransformedImageUrl } from "@/lib/storage"
import { discountPercent } from "@/lib/format"
import { ProductCard, type ProductCardData } from "./product-card"
import { CardAddButton } from "./card-add-button"
import { ProductImage } from "./product-image"
import { ShowcaseBadges } from "./showcase-badges"

// Phones show ~2.4 cards (the next one peeks); beside the desktop tile, 4-5.
const ITEM = "basis-[42%] pl-3 sm:basis-1/3 md:basis-1/4 xl:basis-1/5"
const SIZES = "(min-width: 1280px) 190px, (min-width: 768px) 24vw, (min-width: 640px) 32vw, 40vw"

function formatPrice(price: number): string {
  return `₹${price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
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

export function ShowcaseItems({ kind, initial, layout, priority = false }: {
  kind: ShowcaseKind
  initial: ProductCardData[]
  layout: "grid" | "list" | "select"
  priority?: boolean
}) {
  const shop = layout === "select" ? "d2h-select" : "d2h-core"
  const [cards, setCards] = useState(initial)
  const [page, setPage] = useState(() => {
    if (initial.length === SHOWCASE_BATCH) return 2
    // The first batch again: cards already shown are skipped by id.
    return layout === "select" && initial.length === SELECT_ROW_FIRST ? 1 : null
  })
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const trigger = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const target = trigger.current
    if (!target || !page || failed) return
    const controller = new AbortController()
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      setLoading(true)
      void fetch(`/api/showcase?shop=${shop}&kind=${kind}&page=${page}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error("Showcase unavailable")
          const data: { cards: ProductCardData[]; more: boolean } = await response.json()
          if (controller.signal.aborted) return
          setLoading(false)
          setCards((current) => {
            const ids = new Set(current.map((card) => card.id))
            return current.concat(data.cards.filter((card) => !ids.has(card.id)))
          })
          setPage(data.more && data.cards.length ? page + 1 : null)
        })
        .catch(() => {
          if (controller.signal.aborted) return
          setLoading(false)
          setFailed(true)
        })
    })
    // A rapid swipe can skip directly to the very last card.
    for (let item: Element | null = target; item; item = item.nextElementSibling) {
      observer.observe(item)
    }
    return () => {
      controller.abort()
      observer.disconnect()
    }
  }, [shop, kind, page, failed])

  return (
    <>
      {cards.map((product, index) => {
        // Start the next request with three cards still to browse.
        const ref = index === cards.length - 4 ? trigger : undefined
        if (layout === "grid") return (
          <CarouselItem key={product.id} ref={ref} className={ITEM}>
            <ProductCard product={product} sizes={SIZES} />
          </CarouselItem>
        )
        if (layout === "list") return (
          <div key={product.id} ref={ref}><ProductCard product={product} layout="list" /></div>
        )
        return (
          <article key={product.id} ref={ref} data-slide className="flex w-[calc(50%_-_0.375rem)] shrink-0 snap-start flex-col gap-1.5">
            <ShopLink prefetch={false} href={`/products/${product.id}`} className="group flex flex-1 flex-col gap-1">
              <span className="relative mb-1 block aspect-square overflow-hidden rounded-lg bg-white ring-1 ring-border sm:aspect-[4/3]">
                <ProductImage src={product.images?.[0] ? publicTransformedImageUrl("product_images", product.images[0].path, { width: 480, height: 480, fit: "contain" }) : null} alt="" sizes="(min-width: 1024px) 280px, (min-width: 768px) 22vw, 44vw" priority={priority && index === 0} />
                <ShowcaseBadges product={product} iconOnPhone className="absolute left-2 top-2" />
              </span>
              <span className="line-clamp-2 min-h-9 text-sm leading-[18px] font-semibold break-words group-hover:underline">{product.title}</span>
              <PriceTag product={product} />
            </ShopLink>
            <span className="mb-0.5 text-xs text-muted-foreground">MOQ {product.moq} {product.moq === 1 && product.unit === "pcs" ? "piece" : product.unit}</span>
            <CardAddButton productId={product.id} moq={product.moq} outOfStock={product.is_out_of_stock} />
          </article>
        )
      })}
      {loading && (
        <span role="status" className="min-w-32 shrink-0 snap-start self-center p-3 text-sm text-muted-foreground">
          Loading products…
        </span>
      )}
      {failed && (
        <button type="button" onClick={() => setFailed(false)}
          className="min-w-32 shrink-0 snap-start self-center p-3 text-sm font-semibold text-primary">
          Retry loading products
        </button>
      )}
    </>
  )
}
