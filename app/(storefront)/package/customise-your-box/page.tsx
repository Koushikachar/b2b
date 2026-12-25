import type { Metadata } from "next"
import Image from "next/image"
import { notFound } from "next/navigation"
import { localPackagePreview } from "@/shops/package/local-preview"
import { canSeeShopSlug } from "@/shops/shared/current-shop"
import { CustomBoxForm } from "@/shops/package/custom-box-form"

export const metadata: Metadata = {
  title: { absolute: "Custom Boxes Made to Your Size | Direct2Hub Package" },
  description: "Boxes made to your exact size: 3-ply or 5-ply, brown or white, plain or printed with your logo.",
  alternates: { canonical: "/package/customise-your-box" },
}

export default async function CustomiseYourBoxPage() {
  if (!(await canSeeShopSlug("ecom-package")) && !(await localPackagePreview())) notFound()
  return (
    <div className="min-h-full bg-brand-50 pb-10">
      <div className="bg-brand-navy text-white">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-6 px-4 py-8 md:py-10">
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance md:text-5xl">Custom boxes, made to your size</h1>
            <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-white/85 md:text-lg">
              Enter your size, quantity and material, pick a box style, and get your price from our team.
            </p>
          </div>
          <Image src="/stores/package/mailer-boxes.webp" alt="" width={433} height={442} priority sizes="(min-width: 768px) 260px, 1px" className="hidden h-auto w-64 shrink-0 md:block" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 pt-5 md:pt-8">
        <CustomBoxForm />
      </div>
    </div>
  )
}
