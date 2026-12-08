import type { Metadata } from "next"
import { STORE_PROGRAMMES } from "@/lib/stores"
import { getCachedProducts, getCachedStoreId } from "@/lib/storefront-cache"
import { canSeeShop } from "@/lib/shop-store"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { StoreCard } from "@/components/stores/store-card"

export const metadata: Metadata = {
  title: "Wholesale Stores for Online Sellers in India",
  description:
    "Shop Direct2Hub stores: Core for ready-to-ship wholesale products with GST invoices and delivery across India. Select is coming soon for curated finds.",
  alternates: { canonical: "/stores" },
}

export default async function StoresPage() {
  // Only the stores this person may see (Select is preview-only while in
  // testing), each with one cached count query (perPage 1) for its size.
  const shown = (
    await Promise.all(
      STORE_PROGRAMMES.map(async (store) => {
        const storeId = await getCachedStoreId(store.slug)
        if (!storeId || !(await canSeeShop(storeId))) return null
        return { store, total: (await getCachedProducts({ perPage: 1, sort: "newest", storeId })).total }
      }),
    )
  ).filter((row) => row !== null)

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5">
      <Breadcrumbs desktopOnly items={[{ label: "Home", href: "/" }, { label: "Stores" }]} />
      <h1 className="text-xl font-bold tracking-tight">Stores</h1>
      <p className="mt-1 text-sm text-muted-foreground">Pick a store to start sourcing.</p>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {shown.map(({ store, total }, index) => (
          <StoreCard key={store.slug} store={store} productCount={total} priority={index === 0} />
        ))}
      </div>
    </div>
  )
}
