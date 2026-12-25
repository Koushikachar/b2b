import type { Metadata } from "next"
import { localPackagePreview } from "@/shops/package/local-preview"
import { PACKAGE_CARD, STORE_PROGRAMMES } from "@/shops/shared/profiles"
import { getCachedProducts, getCachedStoreId } from "@/lib/storefront-cache"
import { canSeeShop } from "@/shops/shared/current-shop"
import { Breadcrumbs } from "@/components/layout/breadcrumbs"
import { StoreCard } from "@/components/stores/store-card"

export const metadata: Metadata = {
  title: "Stores for Online Sellers in India",
  description:
    "Shop Direct2Hub stores: Core for ready-to-ship products with GST invoices and delivery across India. Select for curated picks for online sellers.",
  alternates: { canonical: "/stores" },
}

export default async function StoresPage() {
  // Only the stores this person may see (Select is preview-only while in
  // testing), each with one cached count query (perPage 1) for its size.
  const shown = (
    await Promise.all(
      [...STORE_PROGRAMMES, PACKAGE_CARD].map(async (store) => {
        const storeId = await getCachedStoreId(store.slug)
        const visible = storeId && ((await canSeeShop(storeId)) || (store === PACKAGE_CARD && (await localPackagePreview())))
        if (!visible) return null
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
