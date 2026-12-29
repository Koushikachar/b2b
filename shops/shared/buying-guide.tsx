import type { ReactNode } from "react"
import Link from "next/link"
import { SectionHeader } from "@/components/storefront/section-header"

/** Short, visible answers under a shop page: what is sold here and how to buy it. */
export function BuyingGuide({ title, blocks }: { title: string; blocks: { heading: string; body: ReactNode }[] }) {
  return (
    <section aria-label={title} className="below-fold mx-auto w-full max-w-7xl px-4 py-6 md:py-8">
      <SectionHeader title={title} />
      <div className="mt-3 grid gap-3 md:grid-cols-3 md:gap-4">
        {blocks.map((block) => (
          <div key={block.heading} className="rounded-xl border border-brand-200 bg-brand-50 p-4 sm:p-5">
            <h3 className="font-bold text-brand-navy">{block.heading}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground">{block.body}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

export function GuideLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} prefetch={false} className="font-semibold text-brand-800 underline underline-offset-4 hover:text-primary">
      {children}
    </Link>
  )
}
