"use server";
import { getShopStore } from "@/shops/shared/current-shop";

import { needsVerifiedPhone } from "@/lib/auth/phone-required";
import { isSmsEnabled } from "@/lib/auth/sms";
import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { toDeliverySnapshot, type DeliverySnapshot } from "@/lib/orders/delivery";
import { logStorefrontEvent } from "@/lib/storefront/events";

// Checkout: converts the buyer's cart into one order per supplier by calling
// the `create_orders_from_cart` RPC. Nothing about price, supplier or total
// is trusted from the browser — the RPC recomputes everything from canonical
// data, and this action only supplies the authenticated buyer, the validated
// address (loaded server-side from the buyer's own address book) and a
// client-generated idempotency key that makes retries safe.

export type CheckoutActionState = {
  ok: boolean;
  message: string;
  orderIds: string[];
};

const errState = (message: string): CheckoutActionState => ({
  ok: false,
  message,
  orderIds: [],
});

const placeOrderSchema = z.object({
  addressId: z.string().uuid("Choose a delivery address."),
  requestId: z.string().uuid("Missing checkout request id."),
  buyerNote: z.string().trim().max(500, "Keep the note under 500 characters.").optional(),
  useWallet: z.boolean(),
});

type AddressRow = {
  id: string;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  instructions: string | null;
};

/** Load the buyer's own address, or null. Never trusts a browser-supplied id. */
async function loadOwnAddress(
  supabase: SupabaseClient,
  buyerId: string,
  addressId: string,
): Promise<DeliverySnapshot | null> {
  const { data } = await supabase
    .from("buyer_addresses")
    .select(
      "id, full_name, phone, line1, line2, city, state, pincode, instructions",
    )
    .eq("id", addressId)
    .eq("buyer_id", buyerId)
    .maybeSingle();
  if (!data) return null;
  const row = data as AddressRow;
  return toDeliverySnapshot({
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    instructions: row.instructions,
    isDefault: false,
  });
}

export async function placeOrder(
  _prev: CheckoutActionState,
  formData: FormData,
): Promise<CheckoutActionState> {
  const parsed = placeOrderSchema.safeParse({
    addressId: formData.get("addressId"),
    requestId: formData.get("requestId"),
    buyerNote: formData.get("buyerNote") || undefined,
    useWallet: formData.get("useWallet") === "on",
  });
  if (!parsed.success) {
    return errState(
      parsed.error.issues[0]?.message ?? "Check the order details and try again.",
    );
  }

  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) {
    return errState("You must be signed in to place an order.");
  }
  if (needsVerifiedPhone(user, isSmsEnabled())) {
    return errState("Verify your mobile number to place an order.");
  }

  const delivery = await loadOwnAddress(supabase, user.id, parsed.data.addressId);
  if (!delivery) {
    return errState("Choose a valid delivery address from your saved addresses.");
  }

  // Items can go out of stock after they were added to the cart.
  const { data: cartRows } = await supabase
    .from("cart_items")
    .select("product_id")
    .eq("buyer_id", user.id);
  const cartProductIds = [...new Set((cartRows ?? []).map((row) => row.product_id as string))];
  if (cartProductIds.length > 0) {
    const { data: unavailable, error: stockError } = await supabase
      .from("products")
      .select("title")
      .in("id", cartProductIds)
      .eq("is_out_of_stock", true);
    if (!stockError && unavailable && unavailable.length > 0) {
      const names = unavailable.map((row) => row.title as string).join(", ");
      return errState(`Out of stock: ${names}. Remove it from your cart to place the order.`);
    }
  }

  const { data, error } = await supabase.rpc("create_orders_from_cart", {
    p_delivery: delivery,
    p_buyer_note: parsed.data.buyerNote ?? null,
    p_idempotency_key: parsed.data.requestId,
    // The RPC re-reads the balance under a lock; the browser never sends an amount.
    p_use_wallet: parsed.data.useWallet,
    // The shop being checked out: only its cart lines become orders.
    p_store_id: (await getShopStore()).id,
  });

  if (error) {
    // The RPC raises only our own user-facing messages (MOQ, minimum value,
    // availability); anything else is logged and answered generically so raw
    // database errors never reach the browser.
    console.error("placeOrder RPC failed:", error.code, error.message);
    const known = [
      "This shop is not open",
      "Not enough credits",
      "Minimum order quantity not met",
      "minimum order value",
      "no orderable items",
      "Delivery address",
      "Invalid phone",
      "Invalid PIN",
      "signed in",
      "Missing checkout",
      "Verify your mobile number",
      "This account is suspended",
    ].some((needle) => error.message.includes(needle));
    return errState(
      known
        ? error.message.replace(/^.*?:\s*/, "")
        : "Could not place your order. Your cart was not changed — try again.",
    );
  }

  const payload = data as {
    orders: { order_id: string }[];
    duplicate: boolean;
    skipped: number;
  };
  const orderIds = (payload?.orders ?? []).map((o) => o.order_id);
  if (orderIds.length === 0) {
    return errState("Your cart has no orderable items.");
  }

  // The RPC already cleared the ordered cart lines; refresh their views.
  revalidatePath("/cart");
  revalidatePath("/checkout");

  // No WhatsApp alerts: new orders appear on the supplier's dashboard. A
  // duplicate (idempotent) replay logs nothing twice.
  if (!payload.duplicate) {
    // Conversion is per session, so one event per order is correct: several
    // supplier orders in one checkout still count as one ordering session.
    // Analytics is best-effort and runs after the response is committed.
    const { data: orderRows } = await supabase
      .from("orders")
      .select("id, supplier_id, store_id")
      .in("id", orderIds);
    const suppliers = (orderRows ?? []) as { id: string; supplier_id: string; store_id: string | null }[];

    if (suppliers.length > 0) {
      after(() =>
        Promise.all(
          suppliers.map((order) =>
            logStorefrontEvent({
              supplierId: order.supplier_id,
              event: "order",
              buyerId: user.id,
              storeId: order.store_id,
            }),
          ),
        ),
      );
    }
  }

  // Navigate from the server: the revalidated /checkout renders "Nothing to
  // check out" (cart now empty) and would unmount the form before any
  // client-side redirect could run, hiding the confirmation.
  // Replace checkout in history: Back from the confirmation goes to the cart,
  // not to a stale "Place order" screen for an order that's already placed.
  redirect(`/checkout/success?orders=${orderIds.join(",")}`, RedirectType.replace);
}
