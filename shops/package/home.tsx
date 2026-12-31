import { ShopLink } from "@/components/storefront/shop-link"
import Link from "next/link"
import { cn } from "cn"
import { ProductCard, type ProductCardData } from "@/components/storefront/product-card"
import { ProductImage } from "@/components/storefront/product-image"
import { publicImageUrl } from "@/lib/storage"
import { OUT_OF_STOCK } from "@/lib/stock"
import { SHOPS } from "@/shops/shared/slugs"
import { getCachedHomeBanners, getCachedMegaMenuCategories } from "@/lib/storefront-cache"

type Tile = { id: string; slot: string; title: string | null; link_url: string | null; image_path: string }

/** Category and industry tiles from Dashboard → Banners. */
export async function getPackageTiles() {
  const rows = ((await getCachedHomeBanners()) as Tile[])
    .filter((row) => row.image_path !== "pending")
    // Tiles saved with a product's old address open it without a redirect.
    .map((row) => (row.link_url?.startsWith("/products/") ? { ...row, link_url: SHOPS["ecom-package"].home + row.link_url } : row))
  return {
    categories: rows.filter((row) => row.slot === "package_category"),
    industries: rows.filter((row) => row.slot === "package_industry"),
  }
}

/** Large photo tiles, four in a row, with the name underneath. Nothing shows until a tile is added. */
export function PackageTiles({ title, tiles }: { title: string; tiles: Tile[] }) {
  if (tiles.length === 0) return null
  return (
    <section aria-label={title} className="mx-auto w-full max-w-7xl px-4 pt-8 pb-2 md:pt-12">
      <h2 className="mb-4 text-center text-2xl font-bold tracking-tight text-balance text-brand-navy md:mb-6 md:text-3xl">{title}</h2>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-4 md:gap-x-5 md:gap-y-8">
        {tiles.map((tile) => (
          <li key={tile.id}>
            <Link
              href={tile.link_url ?? "/package"}
              prefetch={false}
              className="group press block rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <span
                className="relative block aspect-square w-full overflow-hidden rounded-xl border border-brand-200 bg-brand-50 transition-colors group-hover:border-primary"
              >
                <ProductImage
                  fit="cover"
                  src={publicImageUrl("banners", tile.image_path)}
                  alt=""
                  sizes="(min-width: 768px) 300px, 50vw"
                />
              </span>
              <span
                className="mt-2 block text-sm leading-snug font-semibold text-foreground group-hover:text-brand-800 sm:text-base"
              >
                {tile.title}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Package's sold-out products: their own category, shown only when there are any. */
export async function PackageOutOfStockLink({ storeId }: { storeId: string }) {
  const soldOut = (await getCachedMegaMenuCategories(storeId)).find((category) => category.slug === OUT_OF_STOCK.slug)
  if (!soldOut) return null
  return (
    <p className="px-4 pt-3 text-center">
      <Link href={`/category/${OUT_OF_STOCK.slug}`} prefetch={false} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground">
        {OUT_OF_STOCK.name} ({soldOut.product_count})
      </Link>
    </p>
  )
}

/** The categories as one row of small photos above a product list; the open one is marked. */
export async function PackageCategoryRow({ query = "" }: { query?: string }) {
  const { categories } = await getPackageTiles()
  if (categories.length === 0) return null
  return (
    <nav aria-label="Packaging categories" className="mb-4">
      <ul className="no-scrollbar relative -mx-4 flex snap-x scroll-pl-4 gap-2.5 overflow-x-auto px-4 pt-0.5 pb-1 lg:mx-0 lg:px-0.5">
        {categories.map((tile) => {
          const active = query !== "" && tile.link_url === `/package?q=${encodeURIComponent(query)}`
          return (
            <li key={tile.id} className="w-[92px] shrink-0 snap-start sm:w-[100px]">
              <Link
                href={tile.link_url ?? "/package"}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className="group press block rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <span className={cn("relative block aspect-square w-full overflow-hidden rounded-lg border bg-brand-50 transition-colors", active ? "border-primary ring-2 ring-primary/20" : "border-border group-hover:border-brand-300")}>
                  <ProductImage fit="cover" src={publicImageUrl("banners", tile.image_path)} alt="" sizes="100px" />
                </span>
                <span className={cn("mt-1.5 line-clamp-2 block text-center text-xs leading-snug font-semibold group-hover:text-brand-800", active ? "text-brand-800" : "text-foreground")}>
                  {tile.title}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** What every Package order gets, above the banner. */
export function PackagePromises() {
  return (
    <ul aria-label="With every order" className="flex flex-wrap items-center justify-center gap-x-8 gap-y-1 bg-brand-navy px-4 py-2 text-xs font-semibold text-white sm:text-sm">
      <li>GST included in every price</li>
      <li>Free delivery across India</li>
      <li className="max-sm:hidden">Order before 12 PM, ships today</li>
      <li className="max-lg:hidden">Your logo printed from 500 boxes</li>
    </ul>
  )
}

/** Twelve mixed products; the whole range is one tap away. */
export function PackageProducts({ products }: { products: ProductCardData[] }) {
  if (products.length === 0) return null
  return (
    <section aria-labelledby="supplies-heading" className="mx-auto w-full max-w-7xl px-4 py-8 md:py-12">
      <div className="mb-5 text-center md:mb-7">
        <h2 id="supplies-heading" className="text-2xl font-bold tracking-tight text-balance text-brand-navy md:text-3xl">All packing material</h2>
        <ShopLink href="/products" prefetch={false} className="mt-1 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-primary">
          View all
        </ShopLink>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
        {products.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </section>
  )
}
