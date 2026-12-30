import { NotInDropship } from "@/components/storefront/not-in-dropship"
import { ShopLink } from "@/components/storefront/shop-link"
import { publicTransformedImageUrl } from "@/lib/storage"
import { Card } from "@/components/ui/card"
import { CardAddButton, FromPrice } from "@/components/storefront/card-add-button"
import { ProductImage } from "@/components/storefront/product-image"
import { ShowcaseBadges, hasShowcaseBadge } from "@/components/storefront/showcase-badges"
import { discountPercent } from "@/lib/format"
import { Money } from "@/components/layout/storefront-data"
import { stockNote } from "@/lib/stock"
import { packRupees, type PackPrice } from "@/shops/package/sizes-and-prices"

export type ProductCardData = {
  id: string
  title: string
  unit: string
  moq: number
  negotiable?: boolean
  images?: { path: string; sort: number }[] | null
  pricing: { customer_price: number } | null
  /** Optional MRP; shown struck through with the discount when higher. */
  mrp?: number | null
  is_out_of_stock?: boolean
  /** Select: how many are left, from the partner's stock list. */
  stock_qty?: number | null
  store?: { slug: string } | null
  /** Package, GST included: the lowest pack and price per box, bag or roll. */
  pack_price?: PackPrice | null
  /** Showcase flags: a "Winning" / "Hot Selling" badge on the card. */
  is_winning?: boolean
  is_hot_selling?: boolean
  supplier?: {
    business_name?: string
    city?: string
    state?: string
    logo_path?: string | null
  } | null
}

function coverUrl(product: ProductCardData): string | null {
  const images = product.images
  if (!images || images.length === 0) return null
  const sorted = [...images].sort((a, b) => a.sort - b.sort)
  return publicTransformedImageUrl("product_images", sorted[0].path, {
    width: 640,
    height: 640,
    fit: "contain",
  })
}

/** Select and Dropship: "100+ in stock", or how few are left. */
function StockLine({ product }: { product: ProductCardData }) {
  const note = stockNote(product)
  if (!note) return null
  return (
    <p className={note.low ? "text-xs font-semibold text-brand-800" : "text-xs font-medium text-success"}>
      {note.label}
      {note.low ? <span className="block font-normal text-muted-foreground">New batch arriving soon</span> : null}
    </p>
  )
}

/** Price (product-page style), with the MRP struck through and the discount when there is one. */
function PriceLine({ price, mrp, pack }: { price: number; mrp: number | null; pack?: PackPrice | null }) {
  if (pack) {
    return (
      <div className="tabular-nums">
        <p className="flex flex-wrap items-baseline gap-x-1">
          <FromPrice />
          <span className="text-lg font-bold tracking-tight text-foreground">{packRupees(pack.piece?.price ?? pack.from)}</span>
          {pack.piece ? <span className="text-xs text-muted-foreground">/ {pack.piece.unit}</span> : null}
        </p>
        <p className="text-xs text-muted-foreground">{pack.piece ? `Packs from ${packRupees(pack.from)}, ` : null}GST included</p>
      </div>
    )
  }
  const off = discountPercent(mrp, price)
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
      <FromPrice />
      <span className="text-lg font-bold tracking-tight text-foreground">
        <Money value={price} />
      </span>
      {off > 0 && mrp != null ? (
        <span className="flex w-full items-baseline gap-1.5 text-xs">
          <span className="text-muted-foreground line-through"><Money value={mrp} /></span>
          <span className="font-semibold text-success">{off}% off</span>
        </span>
      ) : null}
    </div>
  )
}

export function ProductCard({
  product,
  priority = false,
  sizes = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw",
  layout = "grid",
}: {
  product: ProductCardData
  priority?: boolean
  sizes?: string
  /** "list": a full-width row (photo left, details right) for list view. */
  layout?: "grid" | "list"
}) {
  const soldOut = product.is_out_of_stock === true
  if (layout === "list") return <ProductRow product={product} priority={priority} soldOut={soldOut} />
  return (
    <Card className="group flex h-full flex-col gap-0! overflow-hidden border-border py-0! transition-shadow hover:shadow-md">
      <ShopLink href={`/products/${product.id}`} className="block press">
        <div className="relative aspect-square w-full overflow-hidden bg-muted">
          {/* relative: the fill image positions against this wrapper, its direct parent. */}
          <div className={soldOut ? "relative size-full opacity-55" : "relative size-full"}>
            <ProductImage
              src={coverUrl(product)}
              alt={product.title}
              priority={priority}
              sizes={sizes}
            />
          </div>
          {soldOut || hasShowcaseBadge(product) ? (
            <span className="absolute top-2 left-2 flex flex-col items-start gap-1">
              {/* Phones: small icon squares so a narrow card's photo stays
                  visible; icon + word from sm up. */}
              <NotInDropship><ShowcaseBadges product={product} iconOnPhone /></NotInDropship>
              {soldOut ? (
                <span className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-2 py-1 text-[11px] leading-none font-semibold text-foreground shadow-xs">
                  <span aria-hidden className="size-1.5 rounded-full bg-destructive" />
                  Out of stock
                </span>
              ) : null}
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-1 px-2.5 pt-2">
          <p className="line-clamp-2 min-h-9 text-sm leading-snug font-semibold">
            {product.title}
          </p>

          {product.pricing ? (
            <PriceLine price={product.pricing.customer_price} mrp={product.mrp ?? null} pack={product.pack_price} />
          ) : (
            <p className="text-sm font-medium text-muted-foreground">
              Price on request
            </p>
          )}
          <StockLine product={product} />
        </div>
      </ShopLink>

      <div className="mt-auto px-2.5 pt-1.5 pb-2.5">
        <CardAddButton
          productId={product.id}
          moq={product.moq}
          outOfStock={product.is_out_of_stock}
        />
      </div>
    </Card>
  )
}

/** List-view row: photo on the left, title, price and the cart control on the right. */
function ProductRow({
  product,
  priority,
  soldOut,
}: {
  product: ProductCardData
  priority: boolean
  soldOut: boolean
}) {
  const href = `/products/${product.id}` as const
  return (
    <Card className="flex-row! items-stretch gap-0! overflow-hidden border-border py-0! transition-shadow hover:shadow-md">
      <ShopLink href={href} className="press relative block aspect-square w-28 shrink-0 bg-muted sm:w-36" tabIndex={-1} aria-hidden>
        <div className={soldOut ? "relative size-full opacity-55" : "relative size-full"}>
          <ProductImage src={coverUrl(product)} alt="" priority={priority} sizes="144px" />
        </div>
      </ShopLink>
      <div className="flex min-w-0 flex-1 flex-col gap-1 p-2.5">
        <NotInDropship><ShowcaseBadges product={product} /></NotInDropship>
        <ShopLink href={href} className="line-clamp-2 text-sm leading-snug font-semibold hover:underline">
          {product.title}
        </ShopLink>
        {product.pricing ? (
          <PriceLine price={product.pricing.customer_price} mrp={product.mrp ?? null} pack={product.pack_price} />
        ) : (
          <p className="text-sm font-medium text-muted-foreground">Price on request</p>
        )}
        <StockLine product={product} />
        <p className="text-xs text-muted-foreground">MOQ {product.moq}</p>
        <div className="mt-auto pt-1 sm:max-w-56">
          <CardAddButton productId={product.id} moq={product.moq} outOfStock={soldOut} />
        </div>
      </div>
    </Card>
  )
}
