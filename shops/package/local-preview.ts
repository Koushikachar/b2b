import "server-only"
import { cookies, headers } from "next/headers"
import { lowestPiecePrice, priceWithGst } from "@/shops/package/sizes-and-prices"
import { PRODUCT_DETAIL_COLUMNS } from "@/lib/storefront"
import { STORE_COOKIE_NAME } from "@/lib/store-context-types"
import { createAdminClient } from "@/lib/supabase/admin"
import type { ProductCardData } from "@/components/storefront/product-card"

/**
 * Lets `next dev` on localhost show the unpublished Package products as they
 * are in the dashboard. Never true in production; read only, no cart or orders.
 */
export async function localPackagePreview() {
  if (process.env.NODE_ENV !== "development") return false
  const host = (await headers()).get("host") ?? ""
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)
}

/** Is this a localhost visitor looking at Package while it is closed to them? */
export async function previewingPackage(shopSlug: string) {
  return shopSlug !== "ecom-package"
    && (await cookies()).get(STORE_COOKIE_NAME)?.value === "ecom-package"
    && await localPackagePreview()
}

/** The Package products matching every search word, newest first like the live list. */
export async function previewProducts(storeId: string, query = ""): Promise<ProductCardData[]> {
  if (!(await localPackagePreview())) return []
  const { data, error } = await createAdminClient()
    .from("products")
    .select("id, title, description, price_per_unit, gst_rate, images:product_images(path, sort), variants:product_variants(label, price)")
    .eq("store_id", storeId)
    .in("status", ["draft", "approved"])
    // The 140 older drafts (D2HP-…) are the same goods from an earlier import.
    .like("seller_sku", "D2P-%")
    .order("created_at", { ascending: false })
  if (error) throw new Error(`Package preview failed: ${error.message}`)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return (data ?? [])
    .filter((row) => words.every((word) => `${row.title} ${row.description ?? ""}`.toLowerCase().includes(word)))
    .map((row) => ({
      id: row.id,
      title: row.title,
      unit: "pack",
      moq: 1,
      images: row.images,
      // Package adds no margin, so the supplier's price is the customer's price.
      pricing: { customer_price: Number(row.price_per_unit) },
      pack_price: {
        from: priceWithGst(Number(row.price_per_unit), row.gst_rate),
        piece: lowestPiecePrice(row.title, priceWithGst(Number(row.price_per_unit), row.gst_rate), row.variants.map((v) => ({ label: v.label, price: priceWithGst(Number(v.price), row.gst_rate) }))),
      },
    }))
}

/** One unpublished Package product, in the shape the product page gets from getProduct. */
export async function previewProduct(productId: string) {
  if (!(await localPackagePreview())) return null
  const db = createAdminClient()
  const [{ data }, { data: prices }] = await Promise.all([
    db.from("products").select(PRODUCT_DETAIL_COLUMNS).eq("id", productId).maybeSingle(),
    db.from("products").select("price_per_unit, store:store_id(slug), variants:product_variants(id, price)").eq("id", productId).maybeSingle(),
  ])
  const store = (prices as { store: { slug: string } | null } | null)?.store
  if (!data || !prices || store?.slug !== "ecom-package") return null
  return {
    ...data,
    mrp: null,
    is_out_of_stock: false,
    store_slug: store.slug,
    supplier: null,
    pricing: {
      customer_price: Number(prices.price_per_unit),
      customer_sample_price: null,
      customer_price_slabs: [],
      customer_variant_prices: prices.variants.map((v) => ({ id: v.id as string, customer_price: Number(v.price) })),
    },
  }
}
