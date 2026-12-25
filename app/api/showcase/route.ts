import { isShopSlug } from "@/shops/shared/slugs"
import { canSeeShop, getShopStoreBySlug } from "@/shops/shared/current-shop"
import { isShowcaseKind, SHOWCASES, SHOWCASE_BATCH } from "@/lib/showcase"
import { showcaseCards } from "@/lib/showcase-cards"
import { getShowcasePage } from "@/lib/storefront-cache"

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const shop = params.get("shop")
  const kind = params.get("kind") ?? ""
  const page = Number(params.get("page"))
  if (!isShopSlug(shop) || shop === "ecom-package" || !isShowcaseKind(kind) || !Number.isSafeInteger(page * SHOWCASE_BATCH) || !Number.isInteger(page) || page < 2) {
    return new Response(null, { status: 400 })
  }

  const store = await getShopStoreBySlug(shop)
  if (store.slug !== shop || !(await canSeeShop(store.id))) return new Response(null, { status: 404 })

  const { products, total } = await getShowcasePage(SHOWCASES[kind].flag, store.id, SHOWCASE_BATCH, page)
  return Response.json(
    { cards: showcaseCards(products), more: page * SHOWCASE_BATCH < total },
    { headers: { "Cache-Control": "private, no-store" } }
  )
}
