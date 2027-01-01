import { getStoreProgramme } from "@/shops/shared/profiles"
import { Suspense } from "react"
import { notFound, permanentRedirect } from "next/navigation"
import { productPath, type ShopSlug } from "@/shops/shared/slugs"
import type { Metadata } from "next"
import { getCachedProduct } from "@/lib/storefront-cache"
import { publicImageUrl } from "@/lib/storage"
import {
  productPageTitle,
  resolveProductMetaDescription,
  resolveProductMetaTitle,
} from "@/lib/product-meta"
import { priceWithGst } from "@/shops/package/sizes-and-prices"
import { SITE_NAME, SITE_URL } from "@/lib/site"
import { serializeJsonLd } from "@/lib/json-ld"
import { productJsonLd } from "@/lib/seo"
import { ProductDetail, RelatedProductsSection } from "@/app/(storefront)/products/[id]/product-detail"
import { DeliveryVideosSection } from "@/components/storefront/delivery-videos"
import {
  ProductDetailSkeleton,
  ProductGridSkeleton,
} from "@/components/storefront/skeletons"

function getRootCategoryId(product: unknown): string | null {
  const p = product as { category?: unknown }
  if (!p.category) return null
  if (Array.isArray(p.category)) {
    const first = p.category[0] as { id?: string } | undefined
    return first?.id ?? null
  }
  return (p.category as { id?: string }).id ?? null
}

/** What each shop's product page (app/(storefront)/<shop>/products/[id]) tells search engines. */
export async function productMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const product = await getCachedProduct(id)
  if (!product) return {}

  const title = resolveProductMetaTitle(product)
  const description = resolveProductMetaDescription(product)
  const seoImagePath =
    (product.seo_image_path as string | null) ??
    (product.images as { path: string }[] | null)?.[0]?.path ??
    null
  // The site's own resized copy: Facebook fetches an advertised product's picture over a
  // thousand times a day, and each one was the full-size file from Supabase.
  const image = seoImagePath
    ? `${SITE_URL}/_next/image?url=${encodeURIComponent(publicImageUrl("product_images", seoImagePath))}&w=1080&q=75`
    : undefined

  return {
    title: productPageTitle(title),
    description,
    // A Dropship product is a copy: search engines keep the Select page.
    alternates: { canonical: product.source_product_id ? productPath("d2h-select", product.source_product_id as string) : productPath(product.store_slug, id) },
    openGraph: {
      title,
      description,
      url: productPath(product.store_slug, id),
      siteName: SITE_NAME,
      type: "website",
      ...(image ? { images: [{ url: image, alt: title }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  }
}

/** One product page for every shop; a product opened under another shop's address goes to its own. */
export async function ProductRoute({ params, shop }: { params: Promise<{ id: string }>; shop: ShopSlug }) {
  const { id } = await params
  const product = await getCachedProduct(id)

  if (!product) notFound()
  if ((product.store_slug ?? "d2h-core") !== shop) permanentRedirect(productPath(product.store_slug, id))

  const catId = getRootCategoryId(product)

  const pricing = product.pricing as { customer_price?: number } | null
  const isPackage = product.store_slug === "ecom-package"
  const imagePaths = [
    product.seo_image_path as string | null,
    ...((product.images as { path: string }[] | null) ?? []).map(
      (image) => image.path
    ),
  ].filter((path): path is string => Boolean(path))
  const rawCategory = (product as { category?: unknown }).category
  const category = (Array.isArray(rawCategory) ? rawCategory[0] : rawCategory) as
    | { name: string; slug: string }
    | null
    | undefined
  const programme = product.store_slug ? getStoreProgramme(product.store_slug) : null
  const jsonLd = productJsonLd(
    {
      path: productPath(shop, id),
      title: product.title as string,
      description: (product.description as string | null) ?? null,
      seller: programme ? `Direct2Hub ${programme.name}` : product.supplier?.business_name,
      brand: (product.brand as string | null) ?? null,
      sku: (product.seller_sku as string | null) ?? null,
      category: category ?? null,
      imageUrls: [...new Set(imagePaths)].map((path) => publicImageUrl("product_images", path)),
      // The price the page shows: Package prices include GST.
      price: isPackage && pricing?.customer_price != null
        ? priceWithGst(pricing.customer_price, product.gst_rate as number | null)
        : pricing?.customer_price ?? null,
      // Same flag the storefront shows buyers ("Out of stock" badge).
      outOfStock: Boolean(product.is_out_of_stock),
    },
    SITE_URL,
  )

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-7xl px-4 py-5">
            <ProductDetailSkeleton />
          </div>
        }
      >
        <ProductDetail product={product as never} />
      </Suspense>
      {isPackage || shop === "dropshopping" ? null : (
      <Suspense fallback={null}>
        <DeliveryVideosSection
          className="mx-auto mt-6 w-full max-w-7xl px-4"
          supplierId={(product as { supplier_id?: string | null }).supplier_id ?? null}
        />
      </Suspense>
      )}
      {catId && (
        <Suspense
          fallback={
            <div className="mx-auto mt-6 w-full max-w-7xl px-4">
              <ProductGridSkeleton
                count={4}
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
              />
            </div>
          }
        >
          <RelatedProductsSection
            categoryId={catId}
            excludeId={id}
            storeId={(product as { store_id?: string | null }).store_id ?? null}
            packageTitle={isPackage ? (product.title as string) : null}
          />
        </Suspense>
      )}
      {/* Clearance for the fixed mobile buy bar (64px bar + safe-area inset); the
          shell owns bottom-nav clearance. */}
      <div
        aria-hidden
        className="lg:hidden"
        style={{ height: "calc(4rem + var(--safe-area-bottom))" }}
      />
    </>
  )
}
