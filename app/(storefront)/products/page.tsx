import { redirect } from "next/navigation"
import { getShopStore } from "@/shops/shared/current-shop"

/** Old address: the product list now lives in each shop (/select/products). Opens the visitor's own shop. */
export default async function OldProductsAddress({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, shop] = await Promise.all([searchParams, getShopStore()])
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (key === "shop") continue // already read by proxy.ts
    for (const one of [value].flat()) if (one !== undefined) query.append(key, one)
  }
  redirect(`${shop.homeHref}/products${query.size ? `?${query}` : ""}`)
}
