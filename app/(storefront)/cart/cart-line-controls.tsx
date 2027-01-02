"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { announceCartCount } from "@/lib/cart-count-event";
import { removeFromCart, updateCartQty } from "@/lib/buyer/cart-actions";
import { parseQuantityInput } from "@/lib/buyer/cart";

// Rapid +/- clicks coalesce into one server round-trip; the prices on screen
// move with every click (cart-groups.tsx).
const COMMIT_DELAY_MS = 400;
const NOT_SAVED = "Could not update your cart. Check your connection and try again.";

export function CartLineControls({
  cartItemId,
  quantity,
  moq,
  onChange,
  onSaving,
}: {
  cartItemId: string;
  /** What the cart shows now, a change still being saved included. */
  quantity: number;
  moq: number;
  /** Shows a quantity at once; 0 = removed. */
  onChange: (cartItemId: string, quantity: number) => void;
  onSaving: (cartItemId: string, busy: boolean) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  // The stepper never goes below the line's MOQ; only Remove deletes a line.
  const floor = Math.max(1, moq);
  const [draft, setDraft] = useState(String(quantity));

  const timerRef = useRef<number | null>(null);
  const targetRef = useRef<number>(quantity);
  /** The last quantity the server accepted: what a failed change goes back to. */
  const savedRef = useRef<number>(quantity);
  const inFlightRef = useRef(false);
  const removedRef = useRef(false);

  // The text follows the cart. Adjusted during render rather than in an effect,
  // so a stale quantity is never painted.
  const [prevQuantity, setPrevQuantity] = useState(quantity);
  if (prevQuantity !== quantity) {
    setPrevQuantity(quantity);
    setDraft(String(quantity));
  }

  const save = useCallback(
    async function run(value: number): Promise<void> {
      const fd = new FormData();
      fd.set("cartItemId", cartItemId);
      fd.set("quantity", String(value));
      inFlightRef.current = true;
      const result = await updateCartQty({ ok: true, message: "" }, fd).catch(() => ({ ok: false, message: NOT_SAVED }));
      inFlightRef.current = false;
      // Removed meanwhile: the removal has the last word.
      if (removedRef.current) return;
      if (!result.ok) {
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = null;
        setError(result.message);
        onChange(cartItemId, savedRef.current);
        onSaving(cartItemId, false);
        return;
      }
      savedRef.current = value;
      // A click still waiting saves itself and ends the "saving" state.
      if (timerRef.current) return;
      // Clicks that landed meanwhile: save the newest quantity, the one on screen.
      if (targetRef.current !== value) return run(targetRef.current);
      onSaving(cartItemId, false);
      // Coupon and item count are worked out by the server.
      router.refresh();
    },
    [cartItemId, onChange, onSaving, router],
  );

  // Leaving the page within the delay still saves what was on screen.
  useEffect(
    () => () => {
      if (!timerRef.current) return;
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
      if (!inFlightRef.current) void save(targetRef.current);
    },
    [save],
  );

  function schedule(value: number) {
    targetRef.current = value;
    setError("");
    onChange(cartItemId, value);
    onSaving(cartItemId, true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (!inFlightRef.current) void save(targetRef.current);
    }, COMMIT_DELAY_MS);
  }

  function step(delta: number) {
    const current = parseQuantityInput(draft, floor) ?? floor;
    const next = current + delta;
    if (next < floor) return;
    setDraft(String(next));
    schedule(next);
  }

  function commitDraft() {
    const next = parseQuantityInput(draft, floor);
    if (next == null) {
      setDraft(String(quantity));
      return;
    }
    if (next === quantity) return;
    setDraft(String(next));
    schedule(next);
  }

  function remove() {
    // Cancel any pending debounce so we never write a quantity to a deleted line.
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const fd = new FormData();
    fd.set("cartItemId", cartItemId);
    removedRef.current = true;
    onSaving(cartItemId, true);
    // Gone from the screen at once. A failure brings the line back, and a message
    // says so: this row, with its own error text, is no longer there.
    onChange(cartItemId, 0);
    void removeFromCart({ ok: true, message: "" }, fd)
      .catch(() => ({ ok: false, message: NOT_SAVED, cartCount: undefined }))
      .then((result) => {
        if (!result.ok) {
          removedRef.current = false;
          onChange(cartItemId, savedRef.current);
          toast.add({ type: "error", title: result.message });
        } else {
          announceCartCount(result.cartCount);
          // Only when it worked: without a connection this would leave the page.
          router.refresh();
        }
        onSaving(cartItemId, false);
      });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <InputGroup className="w-auto">
          <InputGroupAddon align="inline-start">
            <InputGroupButton
              aria-label="Decrease quantity"
              disabled={(parseQuantityInput(draft, floor) ?? floor) <= floor}
              onClick={() => step(-1)}
            >
              −
            </InputGroupButton>
          </InputGroupAddon>
          <span aria-live="polite" className="sr-only">
            {`Quantity ${draft}`}
          </span>
          <InputGroupInput
            aria-label="Quantity"
            inputMode="numeric"
            autoComplete="off"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-10 text-center font-bold tabular-nums"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              aria-label="Increase quantity"
              onClick={() => step(1)}
            >
              +
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <Button
          type="button"
          variant="outline"
          aria-label="Remove item"
          onClick={remove}
        >
          <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} data-icon="inline-start" />
          {/* Icon only on phones so it fits beside the stepper. */}
          <span className="max-sm:sr-only">Remove</span>
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
