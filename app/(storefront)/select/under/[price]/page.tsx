import type { Metadata } from "next"
import type { CatalogueSearchParams } from "@/lib/catalogue"
import { PRICE_LIMITS, parsePriceLimit } from "@/lib/promotions"
import { UnderPricePage } from "@/shops/select/under-price-page"

type Props = {
  params: Promise<{ price: string }>
  searchParams: Promise<CatalogueSearchParams>
}

export function generateStaticParams() {
  return PRICE_LIMITS.map((limit) => ({ price: String(limit) }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const limit = parsePriceLimit((await params).price)
  if (!limit) return {}
  return {
    title: { absolute: `Wholesale Products Under ₹${limit} | Direct2Hub Select` },
    description: `Wholesale products up to ₹${limit} each for resellers and online stores in India. Live prices, low minimum quantities and a GST invoice with every order.`,
    alternates: { canonical: `/select/under/${limit}` },
  }
}

export default function SelectUnderPricePage(props: Props) {
  return <UnderPricePage {...props} shop="d2h-select" />
}
