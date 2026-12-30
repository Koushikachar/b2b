import { Suspense } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { PackageIcon, Search01Icon, Share08Icon, Wallet01Icon } from "@hugeicons/core-free-icons"
import { AllProductsSection } from "@/components/storefront/home-sections"
import { TopCategoriesSection } from "@/components/storefront/home-categories"
import { RecentlyViewedSection } from "@/components/storefront/home-recently-viewed"
import { SearchMegaMenuSection } from "@/components/storefront/search-mega-menu-section"
import { SectionHeader } from "@/components/storefront/section-header"
import { Skeleton } from "@/components/ui/skeleton"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { getCachedStoreId } from "@/lib/storefront-cache"
import { SellerPanel } from "@/shops/dropship/seller-panel"

const STEPS = [
  { icon: Search01Icon, title: "Choose a product", body: "Prices are in credits. There is no minimum order." },
  { icon: Share08Icon, title: "Sell it at your price", body: "List it in your own online store or share it with your customers." },
  { icon: Wallet01Icon, title: "Order with credits", body: "Got an order? Place it here with your customer's address." },
  { icon: PackageIcon, title: "We pack and ship", body: "Direct2Hub sends it to your customer from Rajkot." },
]

/** Dropship's home: the seller's own numbers first, then how it works, then every product. */
export async function DropshipHome({ searchParams }: { searchParams: CatalogueSearchParams }) {
  const storeId = await getCachedStoreId("dropshopping")
  return (
    <div className="min-h-full bg-white">
      <h1 className="sr-only">Direct2Hub Dropship: products to sell online without buying stock</h1>
      <SearchMegaMenuSection />

      <Suspense fallback={<div className="mx-auto w-full max-w-7xl px-4 pt-3"><Skeleton className="h-52 w-full rounded-xl lg:h-44" /></div>}>
        <SellerPanel />
      </Suspense>

      <section className="mx-auto w-full max-w-7xl px-4 pt-6">
        <SectionHeader title="How it works" />
        <ol className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-3 sm:p-4">
              <span className="flex items-center justify-between text-primary">
                <HugeiconsIcon icon={step.icon} strokeWidth={1.8} aria-hidden className="size-6" />
                <span aria-hidden className="text-sm font-bold text-brand-300 tabular-nums">{i + 1}</span>
              </span>
              <span className="text-sm leading-tight font-bold">{step.title}</span>
              <span className="text-xs leading-relaxed text-muted-foreground">{step.body}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="pt-3">
        <TopCategoriesSection />
      </div>

      <Suspense fallback={null}>
        <RecentlyViewedSection />
      </Suspense>

      <AllProductsSection searchParams={searchParams} storeId={storeId} basePath="/dropship" shopSlug="dropshopping" />
    </div>
  )
}
