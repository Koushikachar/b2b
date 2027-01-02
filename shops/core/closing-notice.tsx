import { HugeiconsIcon } from "@hugeicons/react"
import { DeliveryTruck01Icon } from "@hugeicons/core-free-icons"

/**
 * Core's warehouse moves from Surat to Rajkot (owner, 2027-01-02). Shown on every Core page, and
 * in the Core cart and checkout with a word for products saved for later. After the move: take it
 * out of storefront-shell.tsx, with `closing` in shops/shared/store-tabs.tsx and the line in
 * lib/supplier/cart-reminder.ts.
 */
export function CoreClosingNotice({ inCart }: { inCart: boolean }) {
  return (
    <aside aria-label="Core warehouse notice" className="border-b border-brand-200 bg-brand-50">
      <div className="mx-auto flex w-full max-w-7xl items-start gap-3 px-4 py-3">
        <HugeiconsIcon icon={DeliveryTruck01Icon} strokeWidth={2} aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-700" />
        <p className="text-sm">
          <span className="block font-bold">Core is closing its Surat warehouse soon</span>
          We are moving from Surat to Rajkot, Gujarat.{" "}
          {inCart
            ? "If you saved these products to buy later, now is the time to order."
            : "If you plan to order from Core, please place your order soon."}
        </p>
      </div>
    </aside>
  )
}
