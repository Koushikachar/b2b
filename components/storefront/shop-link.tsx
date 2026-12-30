"use client"

import type { ComponentProps } from "react"
import Link from "next/link"
import { useSearchShop } from "@/components/layout/storefront-data"
import { SHOPS } from "@/shops/shared/slugs"

/** A link to "/products…" of the shop being browsed: /select/products…. */
export function ShopLink({ href, ...props }: ComponentProps<typeof Link> & { href: `/products${string}` }) {
  return <Link href={SHOPS[useSearchShop()].home + href} {...props} />
}
