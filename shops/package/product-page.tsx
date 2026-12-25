import { Suspense } from "react"
import Image from "next/image"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon, ArrowUpRight01Icon, Factory01Icon, Invoice01Icon, ShieldCheckIcon, TruckDeliveryIcon, WhatsappIcon } from "@hugeicons/core-free-icons"
import { ProductBackButton } from "@/components/storefront/product-back-button"
import type { GalleryImage } from "@/components/storefront/product-gallery"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { packageQuestions, packageSpecs } from "@/shops/package/specs-and-questions"
import { d2hWhatsappLink } from "@/lib/orders/whatsapp-link"
import { publicTransformedImageUrl } from "@/lib/storage"
import { sanitizeRichText } from "@/lib/supplier/sanitize"
import { PackagePricePanel } from "@/shops/package/price-panel"
import { ProductActionsIsland, ProductWishlistIcon } from "@/app/(storefront)/products/[id]/product-actions-island"
import { VariantGallery, VariantSelectionProvider, type SelectableVariant } from "@/app/(storefront)/products/[id]/variant-selection"

// The packaging partner delivers these orders, so dispatch and delivery times are the partner's.
const SERVICES = [
  { icon: Factory01Icon, title: "Direct from factory", text: "Made and packed at the factory" },
  { icon: TruckDeliveryIcon, title: "Same day dispatch", text: "Orders before 2 PM ship today" },
  { icon: ShieldCheckIcon, title: "Damage protection", text: "Tell us within 48 hours" },
  { icon: Invoice01Icon, title: "GST invoice", text: "With every order" },
]

const BOARD_LAYERS = [
  { title: "Outer kraft", text: "A tough outside that protects the parcel and gives a smooth face for printing." },
  { title: "Fluting", text: "The wavy middle layer. It takes knocks and stops the box being crushed." },
  { title: "Inner kraft", text: "A clean, smooth inside that adds strength and is gentle on your product." },
]

const SHIPPING = [
  { title: "Delivery", text: "Free delivery across India, usually in 3 to 10 business days depending on your location. Logo printed boxes are made after you approve the design, so they take longer." },
  // The other shops' policy, word for word (shops/shared/profiles.ts).
  { title: "Damage protection", text: "Report transit damage with photos within 48 hours of delivery for a replacement or refund on eligible orders." },
]

/** Package product page: photos on the left, price per box and options on the right. */
export function PackageDetail({ product, images, basePrice, variants }: {
  product: { id: string; title: string; description: string; attributes: Record<string, string> | null; packaging_details: string | null; unit: string; moq: number; gst_rate: number | null; is_out_of_stock?: boolean; store_slug?: string | null; youtube_id: string | null }
  images: GalleryImage[]
  basePrice: number | null
  variants: SelectableVariant[]
}) {
  const isBox = /\bbox\b/i.test(product.title)
  const info = { ...product, variants }
  const specs = packageSpecs(info)
  const questions = packageQuestions(info)
  const whatsappHref = d2hWhatsappLink({ productTitle: product.title, storeSlug: product.store_slug })

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:py-5">
      <ProductBackButton
        title={product.title}
        actions={
          <Suspense fallback={<span className="size-10" aria-hidden />}>
            <ProductWishlistIcon productId={product.id} />
          </Suspense>
        }
      />

      <VariantSelectionProvider variants={variants}>
        <div className="mt-3 grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(340px,420px)] lg:grid-cols-[minmax(0,1fr)_minmax(360px,440px)] lg:gap-10">
          {/* Stays in view while the options scroll. */}
          <div className="min-w-0 md:sticky md:top-20 md:self-start">
            <VariantGallery variants={variants} images={images} title={product.title} negotiable={false} youtubeId={product.youtube_id} finished />
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <h1 className="text-xl leading-snug font-bold tracking-tight text-balance md:text-2xl">{product.title}</h1>
            <PackagePricePanel title={product.title} basePrice={basePrice} gstRate={product.gst_rate} variants={variants} images={images} />

            <Suspense fallback={<Skeleton className="h-11 w-full rounded-md" />}>
              <ProductActionsIsland
                productId={product.id}
                title={product.title}
                image={images[0] ? publicTransformedImageUrl("product_images", images[0].path, { width: 320, height: 320 }) : null}
                moq={product.moq}
                unit={product.unit}
                outOfStock={Boolean(product.is_out_of_stock)}
                variants={variants}
                gstIncluded={{ basePrice, rate: product.gst_rate }}
              />
            </Suspense>

            <section aria-label="Service and delivery">
              <ul className="grid grid-cols-2 gap-2">
                {SERVICES.map(({ icon, title, text }) => (
                  <li key={title} className="flex items-start gap-2.5 rounded-lg border border-border bg-card p-3">
                    <HugeiconsIcon icon={icon} strokeWidth={1.8} aria-hidden className="size-6 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block text-sm leading-tight font-semibold">{title}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{text}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="press mt-2 flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <HugeiconsIcon icon={WhatsappIcon} strokeWidth={2} aria-hidden className="size-5 text-whatsapp-dark" />
                Ask about this product on WhatsApp
                <HugeiconsIcon icon={ArrowUpRight01Icon} strokeWidth={2} aria-hidden className="ml-auto size-4 text-muted-foreground" />
              </a>
            </section>
          </div>
        </div>
      </VariantSelectionProvider>

      <Tabs defaultValue="description" className="mt-8">
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="description">Description</TabsTrigger>
          <TabsTrigger value="shipping">Shipping</TabsTrigger>
        </TabsList>
        <TabsContent value="description" className="mt-4">
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-10">
          <div
            className="max-w-[70ch] text-[15px] leading-relaxed [&_li]:mt-1 [&_p+p]:mt-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:marker:text-primary"
            dangerouslySetInnerHTML={{ __html: sanitizeRichText(product.description ?? "") }}
          />
          <section aria-labelledby="specs-heading" className="overflow-hidden rounded-xl border border-border bg-card">
            <h2 id="specs-heading" className="border-b border-border bg-brand-50 px-4 py-3 text-lg font-bold tracking-tight">Specifications</h2>
            <dl className="divide-y divide-border">
              {specs.map(([name, value]) => (
                <div key={name} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-4 py-2.5 text-sm">
                  <dt className="text-foreground/75">{name}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          </div>
          {isBox ? (
            <section aria-labelledby="board-heading" className="mt-8 grid items-center gap-6 rounded-2xl bg-brand-50 p-5 md:grid-cols-2 md:gap-10 md:p-10">
              <Image src="/stores/package/board-layers.webp" alt="Outer sheet, wavy middle sheet and inner sheet of a corrugated board" width={900} height={929} sizes="(min-width: 768px) 420px, 80vw" className="mx-auto h-auto w-full max-w-md" />
              <div>
                <h2 id="board-heading" className="text-2xl font-bold tracking-tight text-balance md:text-3xl">Layers that protect your parcel</h2>
                <dl className="mt-6 flex flex-col gap-5">
                  {BOARD_LAYERS.map((layer) => (
                    <div key={layer.title}>
                      <dt className="text-lg font-semibold">{layer.title}</dt>
                      <dd className="mt-1 max-w-[52ch] text-[15px] leading-relaxed text-foreground/80">{layer.text}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          ) : null}
        </TabsContent>
        <TabsContent value="shipping" className="mt-4">
          <dl className="flex max-w-[70ch] flex-col gap-4">
            {SHIPPING.map((item) => (
              <div key={item.title}>
                <dt className="font-semibold">{item.title}</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-foreground/80">{item.text}</dd>
              </div>
            ))}
          </dl>
        </TabsContent>
      </Tabs>

      <section aria-labelledby="questions-heading" className="mt-10">
        <h2 id="questions-heading" className="text-2xl font-bold tracking-tight">Frequently asked questions</h2>
        <div className="mt-3 max-w-3xl divide-y divide-border rounded-xl border border-border bg-card">
          {questions.map(({ question, answer }) => (
            <details key={question} className="group px-4">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-2 font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                {question}
                <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} aria-hidden className="size-5 shrink-0 text-primary transition-transform group-open:rotate-180" />
              </summary>
              <p className="max-w-[65ch] pb-4 text-[15px] leading-relaxed text-foreground/80">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}
