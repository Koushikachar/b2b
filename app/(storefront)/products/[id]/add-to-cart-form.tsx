"use client";

import { withoutShop } from "@/shops/shared/slugs";
import { useActionState, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ShoppingCart01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { addToCart, type BuyerActionState } from "@/lib/buyer/cart-actions";
import { announceCartCount } from "@/lib/cart-count-event";
import { parseQuantityInput } from "@/lib/buyer/cart";
import { formatRupees } from "@/lib/format";
import { setCartLine, useCartLine } from "@/lib/cart-lines-store";
import { CartStepper } from "@/components/storefront/card-add-button";
import { packRupees, priceWithGst } from "@/shops/package/sizes-and-prices";
import { useVariantSelection } from "./variant-selection";

const initialState: BuyerActionState = { ok: false, message: "" };

export type AddToCartVariant = {
  id: string;
  label: string;
  customer_price: number | undefined;
  moq: number | null;
};

export function AddToCartForm({
  productId,
  moq,
  unit,
  variants,
  signedIn,
  minOrderValue,
  gstIncluded,
}: {
  /** Package: the button carries the total with GST. */
  gstIncluded?: { basePrice: number | null; rate: number | null };
  /** The minimum order of this product's shop (Core ₹3,000, Select ₹4,000). */
  minOrderValue: number;
  productId: string;
  moq: number;
  unit: string;
  variants: AddToCartVariant[];
  signedIn: boolean;
}) {
  const pathname = usePathname();
  const hideBottomNav = /^\/products\/[^/]+$/.test(withoutShop(pathname));
  const [state, action, pending] = useActionState(addToCart, initialState);
  // Chosen with the chips in the price panel (shared context).
  const { variantId } = useVariantSelection();
  const initialMoq = Math.max(1, variants[0]?.moq ?? moq);
  const [quantity, setQuantity] = useState(initialMoq);
  // Typed text mirrors the committed quantity; it only becomes the quantity
  // on blur/Enter so intermediate states ("", "1" while typing "12") are safe.
  const [draft, setDraft] = useState(String(initialMoq));

  const selected = variants.find((v) => v.id === variantId);
  const effectiveMoq = Math.max(1, selected?.moq ?? moq);
  const formId = `add-to-cart-form-${productId}`;
  const loginHref = `/auth/login?next=${encodeURIComponent(pathname ?? `/products/${productId}`)}&reason=purchase`;

  const net = selected?.customer_price ?? gstIncluded?.basePrice;
  const addLabel = gstIncluded && net != null
    ? `Add to Cart · ${packRupees(priceWithGst(net * quantity, gstIncluded.rate))}`
    : "Add to Cart";
  // Package has no minimum quantity and no minimum cart value.
  const terms = gstIncluded
    ? "No minimum order"
    : `MOQ: ${effectiveMoq} ${unit}${effectiveMoq > 1 ? "s" : ""}${minOrderValue > 0 ? ` · Minimum cart value ${formatRupees(minOrderValue)}` : " · No minimum cart value"}`;

  // The price makes the phone bar's buttons longer, so their text is smaller.
  const barText = gstIncluded ? "px-2 text-sm" : "text-base";

  function setBoth(next: number) {
    setQuantity(next);
    setDraft(String(next));
  }

  // Clamp up when the chosen variant has a higher MOQ (adjusting state during
  // render on a prop change, React's documented pattern). Never clamps down.
  const [seenVariant, setSeenVariant] = useState(variantId);
  if (seenVariant !== variantId) {
    setSeenVariant(variantId);
    if (quantity < effectiveMoq) setBoth(effectiveMoq);
  }

  function commitDraft() {
    const next = parseQuantityInput(draft, effectiveMoq);
    setBoth(next ?? quantity);
  }

  // The base product's cart line (shared with the listing cards): when it's
  // already in the cart, show that quantity with − / + instead of a fresh add.
  const cartLine = useCartLine(productId);
  const inCart = signedIn && variantId === "base" && cartLine !== null;

  useEffect(() => {
    if (state.ok) {
      toast.add({ type: "success", title: "Added to cart" });
      // Only the cart badge changes: no page refresh, so nothing reloads or jumps.
      announceCartCount(state.cartCount);
      if (state.line?.id) setCartLine(productId, state.line);
    }
    // Each add returns a new state object, so repeat adds toast again.
  }, [state, productId]);

  const stickyBar = (
    <div
      className={`fixed inset-x-0 z-30 bg-card lg:hidden overflow-hidden before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-border before:content-[''] ${
        hideBottomNav
          ? "bottom-0 pb-(--safe-area-bottom)"
          : "bottom-(--bottom-nav-offset)"
      }`}
    >
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 py-2.5">
        <Button
          variant="outline"
          size="lg"
          className={`h-11 flex-1 font-semibold ${barText}`}
          nativeButton={false}
          render={<Link href="/cart" />}
        >
          <HugeiconsIcon icon={ShoppingCart01Icon} strokeWidth={2} className="size-5" />
          View Cart
        </Button>
        {inCart && cartLine ? (
          <CartStepper
            productId={productId}
            line={cartLine}
            min={effectiveMoq}
            className="h-11 flex-[1.6] text-base"
          />
        ) : signedIn ? (
          <Button
            type="submit"
            form={formId}
            size="lg"
            disabled={pending}
            className={`h-11 flex-[1.6] font-semibold ${barText}`}
          >
            <HugeiconsIcon icon={ShoppingCart01Icon} strokeWidth={2} className="size-5" />
            {pending ? "Adding..." : addLabel}
          </Button>
        ) : (
          <Button
            size="lg"
            className={`h-11 flex-[1.6] font-semibold ${barText}`}
            nativeButton={false}
            render={<Link href={loginHref} />}
          >
            <HugeiconsIcon icon={ShoppingCart01Icon} strokeWidth={2} className="size-5" />
            {addLabel}
          </Button>
        )}
      </div>
    </div>
  );

  if (!signedIn) {
    return (
      <>
        <Link href={loginHref} className="hidden lg:block">
          <Button size="lg" className="h-11 w-full text-base font-semibold">
            <HugeiconsIcon icon={ShoppingCart01Icon} strokeWidth={2} className="size-5" />
            {addLabel}
          </Button>
        </Link>
        {stickyBar}
      </>
    );
  }

  if (inCart && cartLine) {
    return (
      <>
        <div className="flex flex-col gap-2">
          <div className="hidden items-center gap-2 lg:flex">
            <CartStepper
              productId={productId}
              line={cartLine}
              min={effectiveMoq}
              className="h-11 w-40 shrink-0"
            />
            <Button
              size="lg"
              className="h-11 flex-1 text-base font-semibold"
              nativeButton={false}
              render={<Link href="/cart" />}
            >
              <HugeiconsIcon icon={ShoppingCart01Icon} strokeWidth={2} className="size-5" />
              Go to Cart
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">In your cart · {terms}</p>
        </div>
        {stickyBar}
      </>
    );
  }

  return (
    <>
      <form id={formId} action={action} className="flex flex-col gap-2">
        <input type="hidden" name="productId" value={productId} />
        {variantId !== "base" && <input type="hidden" name="variantId" value={variantId} />}
        <input type="hidden" name="quantity" value={quantity} />


        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Quantity"
            className="flex h-11 w-full items-center rounded-md border border-input bg-card lg:w-auto"
          >
            <button
              type="button"
              aria-label="Decrease quantity"
              disabled={quantity <= effectiveMoq || pending}
              onClick={() => setBoth(Math.max(effectiveMoq, quantity - 1))}
              className="flex h-full w-14 items-center justify-center text-xl font-semibold text-foreground/70 transition-colors hover:text-foreground disabled:opacity-40 lg:w-10 lg:text-lg"
            >
              −
            </button>
            <input
              aria-label="Quantity"
              inputMode="numeric"
              autoComplete="off"
              disabled={pending}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitDraft}
              onKeyDown={(e) => {
                // Commit on Enter without submitting: the blur handler parses
                // first, and submitting here could read the pre-commit value.
                if (e.key === "Enter") {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-12 min-w-0 flex-1 bg-transparent text-center text-base font-bold tabular-nums outline-none disabled:opacity-40 lg:flex-none lg:text-sm"
            />
            <button
              type="button"
              aria-label="Increase quantity"
              disabled={pending}
              onClick={() => setBoth(quantity + 1)}
              className="flex h-full w-14 items-center justify-center text-xl font-semibold text-foreground/70 transition-colors hover:text-foreground disabled:opacity-40 lg:w-10 lg:text-lg"
            >
              +
            </button>
          </div>
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="hidden h-11 flex-1 text-base font-semibold lg:inline-flex"
          >
            <HugeiconsIcon icon={ShoppingCart01Icon} strokeWidth={2} className="size-5" />
            {pending ? "Adding..." : addLabel}
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">{terms}</p>
        {state.message && (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
      </form>
      {stickyBar}
    </>
  );
}
