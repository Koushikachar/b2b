import type { Metadata } from "next"
import { DEFAULT_OG_IMAGE } from "@/lib/seo"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { DropshipHome } from "@/shops/dropship/home"

export const metadata: Metadata = {
  title: { absolute: "Dropship Products for Online Sellers | Direct2Hub Dropship" },
  description:
    "Sell online in India without buying stock. No minimum order: order with credits, and Direct2Hub packs and ships each order.",
  alternates: { canonical: "/dropship" },
  openGraph: { title: "Sell online without buying stock – Direct2Hub Dropship", url: "/dropship", images: [DEFAULT_OG_IMAGE] },
}

export default async function DropshipPage({ searchParams }: { searchParams: Promise<CatalogueSearchParams> }) {
  return <DropshipHome searchParams={await searchParams} />
}
