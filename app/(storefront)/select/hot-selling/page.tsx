import { listingPage, listingPath, listingTitle } from "@/lib/listing-page"
import { ShowcasePage } from "@/components/storefront/showcase-page"
import { SHOWCASES } from "@/lib/showcase"

type Props = { searchParams: Promise<{ page?: string }> }

export async function generateMetadata({ searchParams }: Props) {
  const page = listingPage((await searchParams).page)
  return {
    title: listingTitle(SHOWCASES["hot-selling"].title + " - Direct2Hub Select", page),
    alternates: { canonical: listingPath("/select/hot-selling", page) },
  }
}

export default async function SelectCollection({ searchParams }: Props) {
  return <ShowcasePage select kind="hot-selling" page={listingPage((await searchParams).page)} />
}
