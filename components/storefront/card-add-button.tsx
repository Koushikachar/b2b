"use client";

import { ShopLink } from "@/components/storefront/shop-link";
import { useActionState, useEffect, useTransition } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Clock01Icon,
  Delete02Icon,
  ShoppingCart01Icon,
} from "@hugeicons/core-free-icons";
import { useSearchShop } from "@/components/layout/storefront-data";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import {
  addToCart,
  removeFromCart,
  updateCartQty,
  type BuyerActionState,
} from "@/lib/buyer/cart-actions";
import { announceCartCount, announceGuestAdd } from "@/lib/cart-count-event";
import { setCartLine, useCartLine, type CartLine } from "@/lib/cart-lines-store";
import { cn } from "@/lib/utils";

const initialState: BuyerActionState = { ok: false, message: "" };

/** "From" before a Package card's price: the cheapest pack; the rest are on the product page. */
export function FromPrice() {
  return useSearchShop() === "ecom-package" ? (
    <span className="text-xs font-medium text-muted-foreground">From</span>
  ) : null;
}

/**
 * Listing-card cart control. Not in the cart: one-tap "Add to cart" (base
 * product at its MOQ). In the cart: a − qty + stepper; at the minimum the −
 * becomes a bin that removes it. Full variant control lives on the product page.
 * Package cards open the product page instead: a pack has to be chosen first.
 */
export function CardAddButton({
  productId,
  moq,
  compact = false,
  outOfStock = false,
}: {
  productId: string;
  moq: number;
  /** Small control used by promo slider rows. */
  compact?: boolean;
  outOfStock?: boolean;
}) {
  const [state, action, pending] = useActionState(addToCart, initialState);
  const line = useCartLine(productId);
  const choosePack = useSearchShop() === "ecom-package";

  useEffect(() => {
    if (state.ok) {
      if (state.guest) announceGuestAdd();
      else toast.add({ type: "success", title: "Added to cart" });
      // Only the cart badge changes: no page refresh, so nothing reloads or jumps.
      announceCartCount(state.cartCount);
      if (state.line?.id) setCartLine(productId, state.line);
    } else if (state.message) {
      toast.add({ type: "error", title: "Could not add to cart", description: state.message });
    }
  }, [state, productId]);

  if (outOfStock) {
    // Plain muted bar: clearly unavailable without looking broken.
    const muted = "border border-border bg-muted text-muted-foreground";
    return compact ? (
      <span
        className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold ${muted}`}
      >
        <HugeiconsIcon icon={Clock01Icon} strokeWidth={2} className="size-3.5" />
        Out of stock
      </span>
    ) : (
      <span
        role="status"
        className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md text-xs font-semibold ${muted}`}
      >
        <HugeiconsIcon icon={Clock01Icon} strokeWidth={2} className="size-4" />
        Out of stock
      </span>
    );
  }

  if (choosePack) {
    return (
      <Button
        variant="outline"
        nativeButton={false}
        render={<ShopLink href={`/products/${productId}`} />}
        className="h-9 w-full justify-center border-primary/40 bg-primary/5 text-xs font-semibold text-brand-700 hover:border-primary hover:bg-primary/10 hover:text-brand-700"
      >
        Choose pack
      </Button>
    );
  }

  if (line) return <CartStepper productId={productId} line={line} min={Math.max(1, moq)} compact={compact} />;

  return (
    <form action={action} className={compact ? "shrink-0" : "w-full"}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="quantity" value={Math.max(1, moq)} />
      <Button
        type="submit"
        variant="outline"
        disabled={pending}
        aria-label="Add to cart"
        aria-busy={pending}
        title="Add to cart"
        className={
          compact
            ? "h-8 min-w-[4.5rem] justify-center gap-1 rounded-lg border-primary/60 bg-card px-2.5 text-xs font-bold tracking-wide text-primary shadow-xs hover:border-primary hover:bg-primary/5 hover:text-primary"
            : "h-9 w-full justify-center gap-1.5 border-primary/40 bg-primary/5 text-xs font-semibold text-primary hover:border-primary hover:bg-primary/10 hover:text-primary"
        }
      >
        {pending ? (
          <Spinner className="size-4" />
        ) : (
          <HugeiconsIcon
            icon={ShoppingCart01Icon}
            strokeWidth={2}
            className={compact ? "size-3.5" : "size-4"}
          />
        )}
        <span>{compact ? "ADD" : "Add to cart"}</span>
      </Button>
    </form>
  );
}

/**
 * − qty + for a product already in the cart. Updates instantly and syncs in
 * the background; a failed save puts the old quantity back.
 */
export function CartStepper({
  productId,
  line,
  min,
  compact = false,
  className,
}: {
  productId: string;
  line: CartLine;
  min: number;
  compact?: boolean;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const atMin = line.quantity <= min;

  const change = (quantity: number) =>
    startTransition(async () => {
      const form = new FormData();
      form.set("cartItemId", line.id);
      form.set("quantity", String(quantity));
      setCartLine(productId, quantity > 0 ? { ...line, quantity } : null);
      const result =
        quantity > 0 ? await updateCartQty(initialState, form) : await removeFromCart(initialState, form);
      if (!result.ok) {
        setCartLine(productId, line);
        toast.add({ type: "error", title: "Could not update your cart", description: result.message });
        return;
      }
      if (quantity === 0) {
        announceCartCount(result.cartCount);
        toast.add({ type: "success", title: "Removed from cart" });
      }
    });

  // Same look as the product page quantity box: white, grey border, plain − / +.
  const button = cn(
    "flex h-full items-center justify-center text-lg font-semibold text-foreground/70 transition-colors hover:text-foreground disabled:opacity-40",
    compact ? "w-8" : "w-10",
  );
  return (
    <div
      role="group"
      aria-label="Quantity in cart"
      className={cn(
        "flex items-center rounded-md border border-input bg-card",
        compact ? "h-8 shrink-0" : "h-9 w-full justify-between",
        className,
      )}
    >
      <button
        type="button"
        className={cn(button, atMin && "text-destructive hover:text-destructive")}
        onClick={() => change(atMin ? 0 : line.quantity - 1)}
        disabled={pending}
        aria-label={atMin ? "Remove from cart" : "Decrease quantity"}
      >
        {atMin ? <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} className="size-4" /> : "−"}
      </button>
      <span
        aria-live="polite"
        className={cn("text-center font-bold text-foreground tabular-nums", compact ? "min-w-6 text-xs" : "flex-1 text-sm")}
      >
        {pending ? <Spinner className="mx-auto size-4" /> : line.quantity}
      </span>
      <button
        type="button"
        className={button}
        onClick={() => change(line.quantity + 1)}
        disabled={pending}
        aria-label="Increase quantity"
      >
        +
      </button>
    </div>
  );
}
