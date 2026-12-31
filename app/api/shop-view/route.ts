import { userAgent } from "next/server"
import { getAuthUser } from "@/lib/auth/session"
import { logStorefrontEvent } from "@/lib/storefront/events"
import { PLATFORM_COMPANY_ID } from "@/lib/supplier/platform"
import { createClient } from "@/lib/supabase/server"
import { canSeeShop, getShopStoreBySlug } from "@/shops/shared/current-shop"
import { isShopSlug } from "@/shops/shared/slugs"

const AUTOMATIC = /headless|lighthouse|bot\b|crawler|spider/i
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** One opened page, sent by StorefrontSession: a product (?product=id) or a shop's home (?shop=slug). */
export async function POST(request: Request) {
  // Browsers say where a request comes from: another website cannot add views.
  const site = request.headers.get("sec-fetch-site")
  if (site && site !== "same-origin") return new Response(null, { status: 403 })
  // Search engines and automatic browsers are not visitors.
  if (userAgent(request).isBot || AUTOMATIC.test(request.headers.get("user-agent") ?? "")) return new Response(null, { status: 204 })
  const params = new URL(request.url).searchParams
  const productId = params.get("product")
  const shop = params.get("shop")
  const supabase = await createClient()
  const user = await getAuthUser(supabase)
  const buyerId = user?.id ?? null

  if (productId) {
    if (!UUID.test(productId)) return new Response(null, { status: 400 })
    // Read with the visitor's own rights: only a product they can see counts. Its shop is set by the database.
    const { data } = await supabase.from("products").select("supplier_id").eq("id", productId).eq("status", "approved").maybeSingle()
    if (!data) return new Response(null, { status: 404 })
    await logStorefrontEvent({ supplierId: data.supplier_id as string, productId, event: "view", buyerId })
    return new Response(null, { status: 204 })
  }

  if (!isShopSlug(shop)) return new Response(null, { status: 400 })
  const store = await getShopStoreBySlug(shop)
  if (store.slug !== shop || !(await canSeeShop(store.id))) return new Response(null, { status: 404 })
  await logStorefrontEvent({ supplierId: PLATFORM_COMPANY_ID, storeId: store.id, event: "view", buyerId })
  return new Response(null, { status: 204 })
}
