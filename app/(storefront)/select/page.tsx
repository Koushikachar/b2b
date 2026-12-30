import type { Metadata } from "next"
import { DEFAULT_OG_IMAGE } from "@/lib/seo"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { SelectHome } from "@/shops/select/home"

export const metadata: Metadata = {
  // absolute: the brand already leads, so skip the "| Direct2Hub" suffix.
  title: { absolute: "Wholesale Products for Online Sellers | Direct2Hub Select" },
  description:
    "Buy winning and hot selling products at wholesale prices on Direct2Hub Select. Made for resellers and online stores in India, with GST invoices.",
  alternates: { canonical: "/select" },
  openGraph: { title: "Wholesale products for online sellers – Direct2Hub Select", url: "/select", images: [DEFAULT_OG_IMAGE] },
}

export default async function SelectPage({
  searchParams,
}: {
  searchParams: Promise<CatalogueSearchParams>
}) {
  return <SelectHome searchParams={await searchParams} shop="d2h-select" />
}
