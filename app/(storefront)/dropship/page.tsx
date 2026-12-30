import { Suspense } from "react"
import type { Metadata } from "next"
import { DEFAULT_OG_IMAGE } from "@/lib/seo"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { SelectHome } from "@/shops/select/home"
import { CreditsBar } from "@/shops/dropship/credits-bar"

export const metadata: Metadata = {
  title: { absolute: "Dropship Products for Online Sellers | Direct2Hub Dropship" },
  description:
    "Dropship products for online sellers in India on Direct2Hub Dropship. Buy with credits, no minimum order, GST invoice with every order.",
  alternates: { canonical: "/dropship" },
  openGraph: { title: "Dropship products for online sellers – Direct2Hub Dropship", url: "/dropship", images: [DEFAULT_OG_IMAGE] },
}

export default async function DropshipPage({
  searchParams,
}: {
  searchParams: Promise<CatalogueSearchParams>
}) {
  return (
    <SelectHome
      searchParams={await searchParams}
      shop="dropshopping"
      top={
        <Suspense fallback={null}>
          <CreditsBar />
        </Suspense>
      }
    />
  )
}
