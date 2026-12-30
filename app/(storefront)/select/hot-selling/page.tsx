import { listingPage, listingPath, listingTitle } from "@/lib/listing-page"
import { ShowcasePage } from "@/shops/shared/showcase-page"
import { SHOWCASES } from "@/lib/showcase"

type Props = { searchParams: Promise<{ page?: string }> }

export async function generateMetadata({ searchParams }: Props) {
  const page = listingPage((await searchParams).page)
  return {
    title: { absolute: listingTitle(SHOWCASES["hot-selling"].selectSeoTitle, page) },
    description: `Buy ${SHOWCASES["hot-selling"].title.toLowerCase()} at wholesale prices for your online store. Live prices, low MOQs and GST invoices, with delivery across India.`,
    alternates: { canonical: listingPath("/select/hot-selling", page) },
  }
}

export default async function SelectCollection({ searchParams }: Props) {
  return <ShowcasePage shop="d2h-select" kind="hot-selling" page={listingPage((await searchParams).page)} />
}
