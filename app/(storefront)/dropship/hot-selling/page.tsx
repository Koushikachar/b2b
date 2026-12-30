import { listingPage, listingPath, listingTitle } from "@/lib/listing-page"
import { ShowcasePage } from "@/shops/shared/showcase-page"

type Props = { searchParams: Promise<{ page?: string }> }

export async function generateMetadata({ searchParams }: Props) {
  const page = listingPage((await searchParams).page)
  return {
    title: { absolute: listingTitle("Hot Selling Dropship Products | Direct2Hub Dropship", page) },
    description: "Hot Selling products on Direct2Hub Dropship, paid with credits, with no minimum order and delivery across India.",
    alternates: { canonical: listingPath("/dropship/hot-selling", page) },
  }
}

export default async function DropshipCollection({ searchParams }: Props) {
  return <ShowcasePage shop="dropshopping" kind="hot-selling" page={listingPage((await searchParams).page)} />
}
