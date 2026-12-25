"use server"

import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { decodeCatalogueCursor, parseCatalogueFilters } from "@/lib/catalogue"
import { getCataloguePage, type CatalogueCategory, type CataloguePage } from "@/lib/storefront"
import {
  getCachedCatalogueCategories,
  getCachedCataloguePage,
  getCachedStoreId,
} from "@/lib/storefront-cache"
import { isShopSlug } from "@/shops/shared/slugs"

const filtersSchema = z.object({
  query: z.string().max(200).default(""),
  categorySlug: z.string().max(120).default(""),
  sort: z.enum(["relevance", "newest", "price_asc", "price_desc", "moq_asc"]),
  minPrice: z.number().finite().nonnegative().optional(),
  maxPrice: z.number().finite().nonnegative().optional(),  minMoq: z.number().int().nonnegative().optional(),
  maxMoq: z.number().int().nonnegative().optional(),
  negotiable: z.boolean().optional(),
  sampleAvailable: z.boolean().optional(),
  imageToken: z.string().max(4096).optional()
,
})

export type CatalogueLoadResult =
  | { ok: true; page: CataloguePage }
  | { ok: false; message: string }

export async function loadCataloguePage(
  input: unknown,
  cursorToken: string | null,
  storeId?: string | null,
): Promise<CatalogueLoadResult> {
  const parsed = filtersSchema.safeParse(input)
  // The page's shop (Core or Select), so later pages never mix the two.
  const store = z.uuid().nullish().safeParse(storeId)
  if (!parsed.success || !store.success) {
    return { ok: false, message: "Those filters are not valid." }
  }

  const cursor = cursorToken ? decodeCatalogueCursor(cursorToken) : null
  if (cursorToken && !cursor) {
    return { ok: false, message: "This page link is invalid. Refresh and try again." }
  }

  try {
    const supabase = await createClient()
    const page = await getCataloguePage(supabase, parsed.data, cursor, store.data)
    return { ok: true, page }
  } catch (error) {
    console.error("[catalogue] load more failed:", error)
    return {
      ok: false,
      message: "Could not load more products. Check your connection and try again.",
    }
  }
}

type HomeCatalogueResult =
  | { ok: true; categoryData: CatalogueCategory[]; initialPage: CataloguePage }
  | { ok: false; message: string }

/**
 * The home page's unfiltered "All products" block, fetched when the visitor
 * scrolls near it instead of shipping in the page (PageSpeed: it was a third of
 * the home payload). Same cached reads the server-rendered catalogue uses: no
 * input, public data only.
 */
export async function loadHomeCatalogue(shopSlug: unknown = "d2h-core"): Promise<HomeCatalogueResult> {
  try {
    const storeId = await getCachedStoreId(isShopSlug(shopSlug) ? shopSlug : "d2h-core")
    const [categoryData, initialPage] = await Promise.all([
      getCachedCatalogueCategories(storeId),
      getCachedCataloguePage(parseCatalogueFilters({}), storeId),
    ])
    return { ok: true, categoryData, initialPage }
  } catch (error) {
    console.error("[catalogue] home catalogue failed:", error)
    return { ok: false, message: "Could not load products. Check your connection and try again." }
  }
}
