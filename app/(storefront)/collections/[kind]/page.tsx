import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { listingPage, listingPath, listingTitle } from "@/lib/listing-page"
import { ShowcasePage } from "@/components/storefront/showcase-page"
import { SHOWCASES, isShowcaseKind } from "@/lib/showcase"

type Props = { params: Promise<{ kind: string }>; searchParams: Promise<{ page?: string }> }

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const page = listingPage((await searchParams).page)
  const { kind } = await params
  // Streaming already sent 200, so keep unknown kinds out of search results.
  if (!isShowcaseKind(kind)) return { robots: { index: false, follow: false } }
  return {
    title: { absolute: listingTitle(SHOWCASES[kind].seoTitle, page) },
    description: `${SHOWCASES[kind].title} on Direct2Hub: ${SHOWCASES[kind].pitch.replace(/\.$/, "").toLowerCase()}. Live prices, low MOQs, GST invoices and 5–7 day delivery.`,
    alternates: { canonical: listingPath(`/collections/${kind}`, page) },
  }
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const { kind } = await params
  if (!isShowcaseKind(kind)) notFound()
  return <ShowcasePage kind={kind} page={listingPage((await searchParams).page)} />
}
