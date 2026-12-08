"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { getSupplierContext } from "@/lib/auth/guard";
import { canAccess } from "@/lib/supplier/permissions";
import { getOrderItemImages } from "@/lib/orders/item-images";

// The supplier changes an order's products. The database function
// edit_order_items checks who may, prices every line from the store and works
// out GST and the wallet; nothing here decides an amount.

const lineSchema = z.object({
  product_id: z.uuid(),
  variant_id: z.uuid().nullable(),
  quantity: z.number().int().min(1).max(100000),
});
const editSchema = z.object({ orderId: z.uuid(), lines: z.array(lineSchema).min(1).max(200) });

export type EditedLine = z.infer<typeof lineSchema>;

export type OrderEditTotals = {
  subtotal: number;
  discount: number;
  gst: number;
  total: number;
  wallet: number;
  wallet_refund: number;
  to_collect: number;
  items: number;
  changed: boolean;
  /** Already received for this order (wallet not counted). */
  paid: number;
  /** New amount still to collect minus what was paid; below 0 = to give back. */
  balance: number;
  /** Money to give back after a payment, by wallet or by hand. */
  cash_refund: number;
  payment_status: string;
  lines: (EditedLine & { unit_price: number; gst_rate: number; title: string })[];
};

export type OrderEditResult = { ok: true; totals: OrderEditTotals } | { ok: false; message: string };

// Messages raised by edit_order_items that are safe and useful to show as they are.
const KNOWN = [
  "Products can only be changed",
  "before processing starts",
  "A payment is already recorded",
  "agreed quotation",
  "Keep at least one product",
  "Too many products",
  "Quantity must be",
  "listed twice",
  "not for sale right now",
  "Nothing was changed",
  "confirm or reject that payment",
  "Choose how the customer gets",
];

export type RefundChoice = "wallet" | "manual";

async function run(
  orderId: string,
  lines: EditedLine[],
  save: boolean,
  refund: RefundChoice | null = null,
): Promise<OrderEditResult> {
  const parsed = editSchema.safeParse({ orderId, lines });
  if (!parsed.success) return { ok: false, message: "Each product needs a quantity between 1 and 100000." };
  if (refund !== null && refund !== "wallet" && refund !== "manual") return { ok: false, message: "Choose how to refund." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("edit_order_items", {
    p_order_id: parsed.data.orderId,
    p_lines: parsed.data.lines,
    p_save: save,
    p_refund: refund,
  });
  if (error) {
    const known = KNOWN.find((text) => error.message.includes(text));
    if (!known) console.error("edit_order_items failed:", error.code, error.message);
    return { ok: false, message: known ? error.message : "Could not update the order. Try again." };
  }
  if (save) {
    revalidatePath("/supplier/dashboard/orders");
    revalidatePath(`/supplier/dashboard/orders/${parsed.data.orderId}`);
    revalidatePath(`/orders/${parsed.data.orderId}`);
    revalidatePath("/orders");
    revalidatePath("/account/wallet");
  }
  return { ok: true, totals: data as OrderEditTotals };
}

/** New amounts for these lines; nothing is saved. */
export async function previewOrderEdit(orderId: string, lines: EditedLine[]): Promise<OrderEditResult> {
  return run(orderId, lines, false);
}

export async function saveOrderEdit(
  orderId: string,
  lines: EditedLine[],
  refund: RefundChoice | null = null,
): Promise<OrderEditResult> {
  return run(orderId, lines, true, refund);
}

/** The supplier sent the refund due by UPI / bank. */
export async function markRefundSent(orderId: string): Promise<{ ok: boolean; message: string }> {
  if (!z.uuid().safeParse(orderId).success) return { ok: false, message: "Order not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_refund_sent", { p_order_id: orderId });
  if (error) {
    if (!error.message.includes("No refund")) console.error("mark_refund_sent failed:", error.code, error.message);
    return { ok: false, message: error.message.includes("No refund") ? "No refund is due on this order." : "Could not save. Try again." };
  }
  revalidatePath(`/supplier/dashboard/orders/${orderId}`);
  revalidatePath(`/orders/${orderId}`);
  return { ok: true, message: "" };
}

export type ProductChoice = {
  id: string;
  title: string;
  unit: string;
  price: number;
  imageUrl: string | null;
  variants: { id: string; label: string; price: number }[];
};

/** This seller's products on sale whose name contains the search. */
export async function searchOrderProducts(query: string, orderId: string): Promise<ProductChoice[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  const ctx = user ? await getSupplierContext(supabase, user.id) : null;
  if (!ctx || !canAccess(ctx.role, "orders")) return [];
  if (!z.uuid().safeParse(orderId).success) return [];
  // Products of the order's own shop (the database refuses others anyway).
  const { data: order } = await supabase.from("orders").select("store_id").eq("id", orderId).eq("supplier_id", ctx.companyId).maybeSingle();
  if (!order) return [];

  const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const { data } = await supabase
    .from("products")
    .select("id, title, unit, product_variants(id, label, sort)")
    .eq("supplier_id", ctx.companyId)
    .eq("store_id", order.store_id as string)
    .eq("status", "approved")
    .eq("is_hidden", false)
    .ilike("title", pattern)
    .order("title")
    .limit(12);
  type Row = {
    id: string;
    title: string;
    unit: string;
    product_variants: { id: string; label: string; sort: number }[] | null;
  };
  type Prices = { product_id: string; customer_price: number; customer_variant_prices: { id: string; customer_price: number }[] };
  const rows = (data ?? []) as unknown as Row[];
  const ids = rows.map((row) => row.id);
  const [images, { data: priceRows }] = await Promise.all([
    getOrderItemImages(supabase, ids),
    ids.length
      ? supabase.from("storefront_prices").select("product_id, customer_price, customer_variant_prices").in("product_id", ids)
      : Promise.resolve({ data: [] }),
  ]);
  const priceOf = new Map(((priceRows ?? []) as Prices[]).map((row) => [row.product_id, row]));
  return rows.flatMap((row) => {
    const prices = priceOf.get(row.id);
    if (!prices) return [];
    const variantPrice = new Map(prices.customer_variant_prices.map((v) => [v.id, Number(v.customer_price)]));
    return [
      {
        id: row.id,
        title: row.title,
        unit: row.unit,
        price: Number(prices.customer_price),
        imageUrl: images.get(row.id) ?? null,
        variants: [...(row.product_variants ?? [])]
          .sort((a, b) => a.sort - b.sort)
          .flatMap((v) => (variantPrice.has(v.id) ? [{ id: v.id, label: v.label, price: variantPrice.get(v.id)! }] : [])),
      },
    ];
  });
}
