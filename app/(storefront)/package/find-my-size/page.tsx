import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  BatteryFullIcon, BirthdayCakeIcon, Book02Icon, Camera01Icon, CandyIcon, Coffee01Icon, Dish01Icon, DrinkIcon, Dress01Icon,
  File02Icon, HeadphonesIcon, Image01Icon, JarIcon, LaptopIcon, MedicineBottle01Icon, NecklaceIcon, PerfumeIcon, Pizza01Icon,
  RunningShoesIcon, SmartPhone01Icon, Tablet01Icon, ToyBrickIcon, TShirtIcon, Watch01Icon,
} from "@hugeicons/core-free-icons"
import { notFound } from "next/navigation"
import { ProductImage } from "@/components/storefront/product-image"
import { ProductCard, type ProductCardData } from "@/components/storefront/product-card"
import { getRecentlyViewedCards } from "@/lib/buyer/actions"
import { localPackagePreview, previewProducts } from "@/shops/package/local-preview"
import { boxesThatFit, boxSize, spareRoom } from "@/shops/package/sizes-and-prices"
import { canSeeShopSlug, getShopStoreBySlug } from "@/shops/shared/current-shop"
import { publicImageUrl } from "@/lib/storage"
import { createClient } from "@/lib/supabase/server"
import { getPackageTiles } from "@/shops/package/home"
import { BoxDrawing } from "@/shops/package/box-drawing"
import { SizeForm } from "@/shops/package/size-form"

export const metadata: Metadata = {
  title: { absolute: "Find My Box Size | Direct2Hub Package" },
  description: "Enter the length, width and height of your item and see the smallest boxes that fit it.",
  alternates: { canonical: "/package/find-my-size" },
}

const SHOWN = { padded: 8, snug: 4 }
/** Usual sizes in inches. */
const ITEMS = [
  ["Phone", SmartPhone01Icon, 6.5, 3.2, 0.5], ["Laptop", LaptopIcon, 13, 9, 1], ["Tablet", Tablet01Icon, 10, 7, 0.5],
  ["Headphones", HeadphonesIcon, 8, 7, 3], ["Power bank", BatteryFullIcon, 5, 3, 1], ["Camera", Camera01Icon, 5, 4, 3],
  ["Book", Book02Icon, 8.5, 5.5, 1], ["A4 papers", File02Icon, 12, 9, 0.5], ["Photo frame", Image01Icon, 10, 8, 1],
  ["Shoes", RunningShoesIcon, 11, 7, 4.5], ["Clothes", TShirtIcon, 10, 8, 2], ["Saree", Dress01Icon, 14, 10, 2],
  ["Mug", Coffee01Icon, 4, 4, 4], ["Wine bottle", DrinkIcon, 12, 3.5, 3.5], ["Perfume", PerfumeIcon, 3, 3, 5],
  ["Watch", Watch01Icon, 4, 4, 2], ["Jewellery", NecklaceIcon, 3, 2, 1], ["Food box", Dish01Icon, 9, 6, 3],
  ["Pizza", Pizza01Icon, 10, 10, 2], ["Cake", BirthdayCakeIcon, 8, 8, 5], ["Mithai box", CandyIcon, 9, 9, 2],
  ["Medicine strip", MedicineBottle01Icon, 4, 2, 0.5], ["Spice jar", JarIcon, 3, 3, 5], ["Toy", ToyBrickIcon, 6, 4, 3],
] as const

const MEASURES = [
  ["Length (L)", "the longest side of your item"],
  ["Width (W)", "from front to back"],
  ["Height (H)", "how tall the item stands"],
]

/** Smallest fitting boxes as product cards, from the live store (or the localhost preview). */
async function fittingBoxes(storeId: string, item: number[], preview: boolean): Promise<{ padded: ProductCardData[]; snug: ProductCardData[] }> {
  const firstFew = <T extends { title: string }>(products: T[]) => {
    const { padded, snug } = boxesThatFit(products, item)
    return { padded: padded.slice(0, SHOWN.padded), snug: snug.slice(0, SHOWN.snug) }
  }
  if (preview) return firstFew(await previewProducts(storeId))
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("products")
    .select("id, title")
    .eq("store_id", storeId)
    .eq("status", "approved")
    .eq("is_hidden", false)
    .eq("is_out_of_stock", false)
    // shortcut: the API returns at most 1,000 rows; page this when the store has more boxes.
    .ilike("title", "% x % inch %box%")
  if (error) throw new Error(`Box sizes query failed: ${error.message}`)
  const { padded, snug } = firstFew(data ?? [])
  const [paddedCards, snugCards] = await Promise.all([padded, snug].map((rows) => getRecentlyViewedCards(rows.map((row) => row.id))))
  return { padded: paddedCards, snug: snugCards }
}

export default async function FindMySizePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [params, allowed, store, { industries }] = await Promise.all([
    searchParams, canSeeShopSlug("ecom-package"), getShopStoreBySlug("ecom-package"), getPackageTiles(),
  ])
  const preview = !allowed && await localPackagePreview()
  if ((!allowed && !preview) || store.slug !== "ecom-package") notFound()

  const cm = params.unit === "cm"
  const sides = [params.l, params.w, params.h].map(Number)
  const valid = sides.every((side) => side > 0 && side <= 500)
  const inches = cm ? sides.map((side) => side / 2.54) : sides
  const boxes = valid ? await fittingBoxes(store.id, inches, preview) : null
  const found = boxes ? boxes.padded.length + boxes.snug.length : 0
  const typed = (valid ? sides.map(String) : ["", "", ""]) as [string, string, string]
  const card = "rounded-2xl border border-brand-200 bg-card p-4 sm:p-6"
  const heading = "text-xl font-bold tracking-tight text-balance text-brand-navy md:text-2xl"

  return (
    <div className="min-h-full bg-brand-50 pb-10">
      <div className="bg-brand-navy text-white">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-6 px-4 py-8 md:py-10">
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance md:text-5xl">Find your perfect box size</h1>
            <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-white/85 md:text-lg">
              Measure your item, enter three numbers, and see the smallest boxes that fit with room for padding.
            </p>
          </div>
          <Image src="/stores/package/mailer-boxes.webp" alt="" width={433} height={442} priority sizes="(min-width: 768px) 260px, 1px" className="hidden h-auto w-64 shrink-0 md:block" />
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 md:pt-8">
        <section aria-labelledby="measure" className={card}>
          <h2 id="measure" className={heading}>How to measure your item</h2>
          <div className="mt-2 grid items-center gap-4 sm:grid-cols-[260px_minmax(0,1fr)] sm:gap-8">
            <BoxDrawing className="mx-auto h-auto w-full max-w-72 text-brand-navy" />
            <div>
              <dl className="divide-y divide-border">
                {MEASURES.map(([name, text]) => (
                  <div key={name} className="flex flex-wrap gap-x-2 py-2.5">
                    <dt className="font-semibold">{name}:</dt>
                    <dd className="text-foreground/80">{text}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-sm text-foreground/80">Measure at the widest points. We leave ½ inch on every side for padding like bubble wrap.</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="packing" className={card}>
          <h2 id="packing" className={heading}>What are you packing?</h2>
          <SizeForm key={`${typed.join("x")}${cm}`} initial={typed} initialUnit={cm ? "cm" : "in"} />
        </section>

        {boxes ? (
          <section id="fits" aria-labelledby="fits-heading" className="scroll-mt-20 pt-2">
            <h2 id="fits-heading" className={heading}>
              {found > 0 ? `Boxes for your ${sides.join(" × ")} ${cm ? "cm" : "inch"} item` : "No ready box is that big"}
            </h2>
            {found > 0 ? (
              <>
                <BoxGroup title="With room for padding" text="Half an inch or more free on every side. Smallest first, so you pay for less empty space." products={boxes.padded} inches={inches} best />
                <BoxGroup title="Snug fit" text="The item goes in, with little or no room for padding. Good for clothes and other soft items." products={boxes.snug} inches={inches} />
              </>
            ) : (
              <p className="mt-1 text-base">
                Check the numbers, or <Link href="/package/customise-your-box" className="font-semibold text-brand-800 underline underline-offset-4">get a box made to your size</Link>.
              </p>
            )}
          </section>
        ) : null}

        <section aria-labelledby="items" className={card}>
          <h2 id="items" className={heading}>Don&apos;t know the size? Pick your item</h2>
          <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {ITEMS.map(([name, icon, l, w, h]) => (
              <li key={name}>
                <Link
                  href={`/package/find-my-size?l=${l}&w=${w}&h=${h}&unit=in#fits`}
                  prefetch={false}
                  className="press flex h-full flex-col items-center gap-1 rounded-xl border border-brand-200 bg-brand-50 px-1.5 py-3 text-center transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <HugeiconsIcon icon={icon} strokeWidth={1.6} aria-hidden className="size-8 text-brand-800" />
                  <span className="text-sm leading-tight font-semibold">{name}</span>
                  <span className="text-xs text-foreground/75 tabular-nums">{l} × {w} × {h}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {industries.length > 0 ? (
          <section aria-labelledby="industries" className={card}>
            <h2 id="industries" className={heading}>Or browse boxes for your industry</h2>
            <ul className="mt-4 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-4">
              {industries.map((tile) => (
                <li key={tile.id}>
                  <Link
                    href={tile.link_url ?? "/package"}
                    prefetch={false}
                    className="group press flex h-full items-center gap-3 rounded-xl border border-brand-200 p-2 transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                      <ProductImage fit="cover" src={publicImageUrl("banners", tile.image_path)} alt="" sizes="128px" />
                    </span>
                    <span className="text-sm leading-snug font-semibold">{tile.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  )
}

function BoxGroup({ title, text, products, inches, best = false }: {
  title: string
  text: string
  products: ProductCardData[]
  inches: number[]
  /** Marks the first box as the closest fit. */
  best?: boolean
}) {
  if (products.length === 0) return null
  return (
    <div className="mt-4">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-0.5 text-sm text-foreground/80">{text}</p>
      <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
        {products.map((product, i) => (
          <li key={product.id} className="flex flex-col">
            <div className={`flex-1 rounded-xl [&>*]:h-full ${best && i === 0 ? "ring-2 ring-primary" : ""}`}>
              <ProductCard product={product} />
            </div>
            <p className="mt-1.5 text-xs text-foreground/80 tabular-nums">
              {best && i === 0 ? <span className="text-sm font-semibold text-brand-800">Closest fit. </span> : null}
              Room left: {spareRoom(boxSize(product.title) ?? [], inches).join(" × ")} inch
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
