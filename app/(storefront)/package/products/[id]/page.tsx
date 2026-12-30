import { ProductRoute, productMetadata } from "@/shops/shared/product-route"

type Props = { params: Promise<{ id: string }> }

export const generateMetadata = ({ params }: Props) => productMetadata({ params })

export default function Page({ params }: Props) {
  return <ProductRoute params={params} shop="ecom-package" />
}
