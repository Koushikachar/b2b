import { Suspense } from "react"
import Link from "next/link"
import { AllProductsSection } from "@/components/storefront/home-sections"
import { ProductImage } from "@/components/storefront/product-image"
import { RecentlyViewedSection } from "@/components/storefront/home-recently-viewed"
import { SearchMegaMenu } from "@/components/storefront/search-mega-menu"
import { SectionHeader } from "@/components/storefront/section-header"
import { Skeleton } from "@/components/ui/skeleton"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { formatRupees } from "@/lib/format"
import { OUT_OF_STOCK } from "@/lib/stock"
import { publicTransformedImageUrl } from "@/lib/storage"
import { getCachedHomeProducts, getCachedMegaMenuCategories, getCachedStoreId } from "@/lib/storefront-cache"
import { NewToList, photosOf } from "@/shops/dropship/new-to-list"
import { MAX_RECHARGE, MIN_RECHARGE } from "@/shops/dropship/packs"
import { SellerPanel } from "@/shops/dropship/seller-panel"

const MONEY_QUESTIONS = [
  { q: "What will I pay for?", a: "The products you order, taken from your credits when you place the order. Delivery is charged separately. Every change is listed on your credits page." },
  { q: "How do I add credits?", a: `Add ${formatRupees(MIN_RECHARGE)} to ${formatRupees(MAX_RECHARGE)} at a time. 1 credit is always ₹1.` },
  { q: "What if an order is cancelled?", a: "Message us before it ships. When an order is cancelled, its credits come back to your balance." },
  { q: "Do I get a GST invoice?", a: "Yes, in rupees. Add your GSTIN under My Account first." },
]

/** Dropship's home: the parcel we send for the seller, what is new to list, then every product. */
export async function DropshipHome({ searchParams }: { searchParams: CatalogueSearchParams }) {
  const storeId = await getCachedStoreId("dropshopping")
  const [categories, products] = await Promise.all([getCachedMegaMenuCategories(storeId), getCachedHomeProducts(storeId)])
  const stocked = categories
    .filter((category) => category.product_count > 0 && category.slug !== OUT_OF_STOCK.slug)
    .sort((a, b) => b.product_count - a.product_count)
  // The parcel shows another product than the sheet right below it.
  const onParcel = products.slice(5).find((product) => photosOf(product).length > 0)

  return (
    <div className="min-h-full bg-white">
      <div data-hero-search>
        <SearchMegaMenu categories={categories} showCategoryChips={false} showCategoryList={false} />
      </div>

      <Suspense fallback={<Skeleton className="mt-3 h-[44rem] w-full rounded-none lg:h-[38rem]" />}>
        <SellerPanel product={onParcel ? { title: onParcel.title as string, path: photosOf(onParcel)[0] } : null} />
      </Suspense>

      <Suspense fallback={null}>
        <NewToList products={products.slice(0, 5)} />
      </Suspense>

      {stocked.length > 0 ? (
        <section className="mx-auto w-full max-w-7xl px-4 pt-10 pb-2 sm:pt-14">
          <SectionHeader title="What does your store sell?" />
          <ul className="mt-2 grid border-t border-border sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
            {stocked.map((category) => (
              <li key={category.id} className="border-b border-border">
                <Link href={`/category/${category.slug}`} className="group press flex min-h-14 items-center gap-3 py-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  <span className="relative block size-10 shrink-0 overflow-hidden rounded-md bg-muted">
                    <ProductImage
                      fit="cover"
                      src={category.image_path ? publicTransformedImageUrl("category_images", category.image_path, { width: 200, height: 200 }) : null}
                      alt=""
                      sizes="40px"
                    />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold group-hover:text-brand-700">{category.name}</span>
                  <span className="text-sm text-muted-foreground tabular-nums">{category.product_count.toLocaleString("en-IN")} <span className="sr-only">products</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mx-auto mt-10 w-full max-w-7xl px-4 sm:mt-14">
        <div className="grid gap-6 rounded-xl bg-brand-50 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] lg:gap-12">
          <h2 className="text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl">Your money, plainly</h2>
          <dl className="grid gap-x-10 gap-y-5 sm:grid-cols-2">
            {MONEY_QUESTIONS.map(({ q, a }) => (
              <div key={q}>
                <dt className="font-semibold">{q}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-foreground/80">{a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <Suspense fallback={null}>
        <RecentlyViewedSection />
      </Suspense>

      <div className="pt-8">
        <AllProductsSection searchParams={searchParams} storeId={storeId} basePath="/dropship" shopSlug="dropshopping" />
      </div>
    </div>
  )
}
