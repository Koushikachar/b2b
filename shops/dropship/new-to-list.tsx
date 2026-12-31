import Link from "next/link"
import { CardAddButton } from "@/components/storefront/card-add-button"
import { ProductImage } from "@/components/storefront/product-image"
import { SectionHeader } from "@/components/storefront/section-header"
import { formatMoney } from "@/lib/format"
import { publicTransformedImageUrl } from "@/lib/storage"
import { getCachedHomeProducts, getCachedProduct } from "@/lib/storefront-cache"
import { stripHtml } from "@/lib/supplier/rich-text"
import { CopyListing } from "@/shops/dropship/copy-listing"
import { productPath } from "@/shops/shared/slugs"

type Photo = { path: string; sort: number }
type NewProduct = Awaited<ReturnType<typeof getCachedHomeProducts>>[number]

export const photosOf = (product: { images?: unknown }) =>
  [...((product.images as Photo[] | null) ?? [])].sort((a, b) => a.sort - b.sort).map((photo) => photo.path)

const photoUrl = (path: string, size: number) =>
  publicTransformedImageUrl("product_images", path, { width: size, height: size, fit: "contain" })

/** Paragraphs and list items stay on their own lines. */
export function listingText(title: string, html: string | null): string {
  const lines = (html ?? "").split(/<\/(?:p|li|h[1-6]|div)>|<br\s*\/?>/i).map((part) => stripHtml(part).trim()).filter(Boolean)
  return [title, ...(lines.length > 0 ? ["", ...lines] : [])].join("\n")
}

const priceOf = (product: NewProduct) => (product.pricing as { customer_price: number } | null)?.customer_price

/** The newest product as a full sheet (all it needs to be listed elsewhere), then the next four. */
export async function NewToList({ products }: { products: NewProduct[] }) {
  const [lead, ...rest] = products
  if (!lead) return null
  const id = lead.id as string
  const title = lead.title as string
  const full = await getCachedProduct(id)
  const text = listingText(title, (full?.description as string | null) ?? null)
  const photos = photosOf(lead)
  const price = priceOf(lead)
  const href = productPath("dropshopping", id)

  return (
    <section id="new-to-list" className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 pt-10 pb-2 sm:pt-14">
      <SectionHeader title="New to list" subtitle="Photos and text are ready for your own store" actionLabel="View all" actionHref="/products" />

      <article className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-10">
        <Link href={href} aria-label={title} className="press grid grid-cols-4 gap-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:grid-cols-[minmax(0,4fr)_minmax(0,1fr)]">
          <span className="relative col-span-4 block aspect-square overflow-hidden rounded-lg border border-border sm:col-span-1 sm:row-span-4 sm:aspect-auto">
            <ProductImage src={photos[0] ? photoUrl(photos[0], 800) : null} alt="" fit="cover" sizes="(min-width: 1024px) 560px, 100vw" />
          </span>
          {photos.slice(1, 5).map((path) => (
            <span key={path} className="relative block aspect-square overflow-hidden rounded-md border border-border sm:col-start-2">
              <ProductImage src={photoUrl(path, 200)} alt="" sizes="(min-width: 640px) 140px, 25vw" />
            </span>
          ))}
        </Link>

        <div className="flex flex-col gap-4 lg:justify-center">
          <h3 className="text-xl leading-snug font-bold tracking-tight text-balance sm:text-2xl">
            <Link href={href} className="hover:text-brand-700">{title}</Link>
          </h3>
          {price != null ? (
            <p className="text-2xl font-bold tracking-tight tabular-nums">
              {formatMoney(price, true)} <span className="text-sm font-normal tracking-normal text-muted-foreground">for one {lead.unit === "pcs" ? "piece" : lead.unit as string}</span>
            </p>
          ) : null}
          <p className="line-clamp-5 max-w-prose text-sm leading-relaxed text-muted-foreground">{text.split("\n").slice(1).join(" ").trim()}</p>
          <p className="text-sm font-medium">{photos.length} photos on the product page</p>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="sm:w-44"><CardAddButton productId={id} moq={lead.moq as number} /></div>
            <CopyListing text={text} />
          </div>
        </div>
      </article>

      <ul className="mt-8 grid border-t border-border sm:grid-cols-2 sm:gap-x-10">
        {rest.slice(0, 4).map((product) => {
          const cover = photosOf(product)
          const cost = priceOf(product)
          return (
            <li key={product.id as string} className="border-b border-border">
              <Link href={productPath("dropshopping", product.id as string)} className="group press flex items-center gap-4 py-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <span className="relative block size-20 shrink-0 overflow-hidden rounded-md border border-border">
                  <ProductImage src={cover[0] ? photoUrl(cover[0], 200) : null} alt="" sizes="80px" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm leading-snug font-semibold group-hover:text-brand-700">{product.title as string}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{cover.length} photos</span>
                </span>
                {cost != null ? <span className="shrink-0 text-right text-sm font-bold tabular-nums">{formatMoney(cost, true)}</span> : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
