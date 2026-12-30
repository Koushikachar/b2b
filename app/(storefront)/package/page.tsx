import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { Suspense } from "react"
import { getPackageTiles, PackageCategoryRow, PackageOutOfStockLink, PackageProducts, PackagePromises, PackageTiles } from "@/shops/package/home"
import { CatalogueSection } from "@/components/storefront/catalogue-section"
import { HomeHeroSection } from "@/components/storefront/home-hero"
import { SearchMegaMenu } from "@/components/storefront/search-mega-menu"
import { CatalogueSkeleton } from "@/components/storefront/skeletons"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { localPackagePreview, previewProducts } from "@/shops/package/local-preview"
import { ProductCard, type ProductCardData } from "@/components/storefront/product-card"
import { attachListingExtras } from "@/lib/storefront"
import { getCachedCataloguePage, getCachedHomeProducts } from "@/lib/storefront-cache"
import { shuffled } from "@/lib/shuffled"
import { ProductCarousel } from "@/components/storefront/product-carousel"
import { SectionHeader } from "@/components/storefront/section-header"
import { getInterestAnswers, getInterestOptions } from "@/shops/shared/interests"
import { createClient } from "@/lib/supabase/server"
import { canSeeShopSlug, getShopStoreBySlug } from "@/shops/shared/current-shop"
import { countCatalogueFilters, parseCatalogueFilters, type CatalogueSearchParams } from "@/lib/catalogue"

/** The category or industry tile a search word belongs to, if any. */
async function tileFor(query: string) {
  const { categories, industries } = await getPackageTiles()
  return [...categories, ...industries].find((t) => t.link_url === `/package?q=${encodeURIComponent(query)}`)
}

/** Tile pages (Mailer boxes, Pizza…) are pages of their own; any other search stays out of Google. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<CatalogueSearchParams> }): Promise<Metadata> {
  const { query } = parseCatalogueFilters(await searchParams)
  const tile = query ? await tileFor(query) : null
  if (tile?.title) {
    return {
      title: { absolute: `${tile.title} by the Pack | Direct2Hub Package` },
      description: `${tile.title} from Direct2Hub Package. Choose the size and pack, see the price per piece with GST included, and get free delivery across India.`,
      alternates: { canonical: `/package?q=${encodeURIComponent(query)}` },
    }
  }
  return {
    title: { absolute: "Packaging Boxes, Courier Bags and Tape | Direct2Hub Package" },
    description: "Shipping boxes, mailer boxes, boxes with your logo, courier bags, packing tape and thermal labels by the pack. GST included and free delivery across India.",
    alternates: { canonical: "/package" },
    ...(query ? { robots: { index: false, follow: true } } : {}),
  }
}

export default async function PackagePage({ searchParams }: {
  searchParams: Promise<CatalogueSearchParams>
}) {
  const [params, allowed, store, { categories, industries }] = await Promise.all([
    searchParams, canSeeShopSlug("ecom-package"), getShopStoreBySlug("ecom-package"), getPackageTiles(),
  ])
  const preview = !allowed && await localPackagePreview()
  if ((!allowed && !preview) || store.slug !== "ecom-package") notFound()
  const filters = parseCatalogueFilters(params)
  const { query } = filters
  // "View all" is the shop's product list; here only while previewing on localhost.
  if (params.all !== undefined && allowed) redirect("/package/products")
  // Searching, filtering or "View all": only the products, like a category page.
  const home = !query && params.all === undefined && !filters.imageToken && countCatalogueFilters(filters) === 0
  const tile = query ? await tileFor(query) : null
  const title = tile?.title ?? (query ? "Matching supplies" : "All packaging supplies")
  return (
    <div className={home ? "min-h-full bg-brand-50" : "min-h-full"}>
      <h1 className="sr-only">Direct2Hub Package: boxes, bags, tape and labels for online sellers</h1>
      {home ? <PackagePromises /> : null}
      {/* Results show the searched words in the header's own search box. */}
      {query ? null : (
        <div data-hero-search>
          <SearchMegaMenu categories={[]} trending={categories.slice(0, 5).map((t) => t.title ?? "")}
            showCategoryChips={false} showCategoryList={false} />
        </div>
      )}
      {home ? (
        <>
          <Suspense fallback={<Skeleton aria-hidden className="aspect-[3/1] w-full rounded-none" />}>
            <HomeHeroSection slot="package_hero" />
          </Suspense>
          <PackageTiles title="Shop by category" tiles={categories} />
          <Suspense fallback={null}>
            <PackageOutOfStockLink storeId={store.id} />
          </Suspense>
          <section aria-label="Find or customise a box" className="mx-auto grid w-full max-w-7xl gap-3 px-4 pt-8 md:grid-cols-2 md:gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-card p-4 sm:p-5">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-brand-navy">Not sure which box fits?</h2>
                <p className="mt-0.5 text-sm text-foreground">Enter your item&apos;s size and see the smallest boxes that fit it.</p>
              </div>
              <Button nativeButton={false} render={<Link href="/package/find-my-size" />} className="h-11 px-5 font-semibold">
                Find my size
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-card p-4 sm:p-5">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-brand-navy">Need your own size?</h2>
                <p className="mt-0.5 text-sm text-foreground">Any size, 6 box styles, plain or with your logo.</p>
              </div>
              <Button nativeButton={false} variant="outline" render={<Link href="/package/customise-your-box" />} className="h-11 px-5 font-semibold">
                Customise your box
              </Button>
            </div>
          </section>
          <Suspense fallback={null}>
            <PackageRecommended storeId={store.id} />
          </Suspense>
          <PackageTiles title="Shop by industry" tiles={industries} />
          <div id="supplies" className="mt-8 scroll-mt-24 bg-card">
            <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-8"><CatalogueSkeleton /></div>}>
              <HomeProducts storeId={store.id} preview={preview} />
            </Suspense>
          </div>
        </>
      ) : (
      <div className="mx-auto w-full max-w-7xl px-4 py-3 sm:py-4">
        <PackageCategoryRow query={query} />
        <Suspense key={query} fallback={<CatalogueSkeleton />}>
          {preview ? <PreviewList storeId={store.id} query={query} title={title} /> : (
            <CatalogueSection searchParams={params} basePath="/package" storeId={store.id}
              title={title} description="Prices include GST." headingLevel="h2" showCategories={false} />
          )}
        </Suspense>
      </div>
      )}
    </div>
  )
}

/** The packaging the visitor said they use most; otherwise a random mix. */
async function PackageRecommended({ storeId }: { storeId: string }) {
  const [answers, options] = await Promise.all([getInterestAnswers("ecom-package"), getInterestOptions("ecom-package")])
  const chosen = options.filter((option) => answers.includes(option.value))
  const searches: CatalogueSearchParams[] = chosen.length > 0 ? chosen.map((option) => ({ q: option.value })) : [{}]
  const lists = await Promise.all(searches.map(async (search) => (await getCachedCataloguePage(parseCatalogueFilters(search), storeId)).items))
  // One of each chosen kind in turn, each product once.
  const turns = Array.from({ length: 24 }, (_, i) => lists.flatMap((list) => list.slice(i, i + 1))).flat()
  const mixed = [...new Map(turns.map((item) => [item.id, item])).values()]
  const products = (chosen.length > 0 ? mixed : shuffled(mixed)).slice(0, 8)
  if (products.length === 0) return null
  return (
    <section aria-label="Recommended for you" className="mx-auto w-full max-w-7xl px-4 pt-8 md:pt-12">
      <SectionHeader title="Recommended for you" subtitle={chosen.length > 0 ? `${chosen.map((option) => option.label).join(", ")}: because you use them most` : "A new pick every visit"} actionLabel="View all" actionHref={chosen.length === 1 ? chosen[0].href : "/products"} />
      <ProductCarousel label="Recommended for you" products={products as unknown as ProductCardData[]} />
    </section>
  )
}

async function HomeProducts({ storeId, preview }: { storeId: string; preview: boolean }) {
  const products = preview
    ? (await previewProducts(storeId)).slice(0, 12)
    : await attachListingExtras(await createClient(), await getCachedHomeProducts(storeId))
  return <PackageProducts products={products as unknown as ProductCardData[]} />
}

/** Localhost only, while the store is closed. */
async function PreviewList({ storeId, query, title }: { storeId: string; query: string; title: string }) {
  const products = await previewProducts(storeId, query)
  return (
    <section aria-label={title}>
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        {products.length} products. Preview on this computer only; ordering opens with the store.
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
        {products.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </section>
  )
}
