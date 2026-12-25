"use server";
import { canSeeShop, getShopStore, getShopStoreById } from "@/shops/shared/current-shop";
import { SHOP_COOKIE_OPTIONS } from "@/shops/shared/slugs";
import { STORE_COOKIE_NAME } from "@/lib/store-context-types";
import { cookies } from "next/headers";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { fetchCustomerPriceMap } from "@/lib/storefront";
import { logStorefrontEvent } from "@/lib/storefront/events";
import {
  describeCoupon,
  validateCouponForOrder,
  type CouponRule,
} from "@/lib/supplier/coupons";
import {
  moqViolation,
  priceForQuantity,
  summarizeCart,
  type CartLinePricing,
  type CartSummary,
} from "@/lib/buyer/cart";

// ---------------------------------------------------------------------------
// Add / update / remove
// ---------------------------------------------------------------------------

export type BuyerActionState = {
  ok: boolean;
  message: string;
  /** After a successful add: lines now in the cart (updates the badge without a page refresh). */
  cartCount?: number;
  /** After add: the base-product cart line, so a card can switch to its − qty + stepper. */
  line?: { id: string; quantity: number };
};

const okState: BuyerActionState = { ok: true, message: "" };
const errState = (message: string): BuyerActionState => ({ ok: false, message });

const addToCartSchema = z.object({
  productId: z.string().uuid("Invalid product."),
  variantId: z.string().uuid().nullish(),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1."),
});

async function approvedProduct(supabase: SupabaseClient, productId: string) {
  const { data } = await supabase
    .from("products")
    .select("id, moq, unit, supplier_id, store_id")
    .eq("id", productId)
    .eq("status", "approved")
    .eq("is_hidden", false)
    .maybeSingle();
  return data as { id: string; moq: number; unit: string; supplier_id: string; store_id: string | null } | null;
}

async function variantRow(
  supabase: SupabaseClient,
  productId: string,
  variantId: string,
): Promise<{ moq: number | null; stock_qty: number } | null> {
  const { data } = await supabase
    .from("product_variants")
    .select("id, moq, stock_qty")
    .eq("id", variantId)
    .eq("product_id", productId)
    .maybeSingle();
  if (!data) return null;
  return { moq: (data.moq as number | null) ?? null, stock_qty: Number(data.stock_qty ?? 0) };
}

export async function addToCart(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const parsed = addToCartSchema.safeParse({
    productId: formData.get("productId"),
    variantId: formData.get("variantId") || undefined,
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) {
    return errState("Check the quantity and try again.");
  }

  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) {
    return errState("You must be signed in to add items to your cart.");
  }

  const { productId, variantId, quantity } = parsed.data;

  const product = await approvedProduct(supabase, productId);
  if (!product) {
    return errState("This product is no longer available.");
  }
  // Separate read so a database without `is_out_of_stock` yet still works.
  const { data: stock, error: stockError } = await supabase
    .from("products")
    .select("is_out_of_stock")
    .eq("id", productId)
    .maybeSingle();
  if (!stockError && stock?.is_out_of_stock) {
    return errState("This product is currently out of stock.");
  }

  const shop = await getShopStoreById(product.store_id);
  // Staff can open a closed shop's products, but its cart and checkout would refuse them.
  if (!(await canSeeShop(shop.id))) return errState("This shop is not open yet.");
  const isPackage = shop.slug === "ecom-package";
  let effectiveMoq = product.moq;
  if (variantId) {
    const variant = await variantRow(supabase, productId, variantId);
    if (!variant) {
      return errState("This variant is no longer available.");
    }
    // Only Package keeps stock per option; elsewhere 0 often means "not counted".
    if (isPackage && variant.stock_qty <= 0) {
      return errState("This size or pack is sold out. Choose another one.");
    }
    effectiveMoq = variant.moq ?? product.moq;
  } else if (isPackage) {
    // A Package product is sold by size and pack: an order without one can't be packed.
    const { count, error } = await supabase
      .from("product_variants")
      .select("id", { count: "exact", head: true })
      .eq("product_id", productId);
    if (error || count) {
      return errState("Open the product and choose a size or pack first.");
    }
  }

  const violation = moqViolation(quantity, effectiveMoq, product.unit);
  if (violation) {
    return errState(violation);
  }

  // Read-then-write instead of upsert: the unique constraint is NULLS NOT
  // DISTINCT, which PostgREST onConflict cannot reliably target for
  // base-product lines (variant_id null).
  const existingQuery = supabase
    .from("cart_items")
    .select("id, quantity")
    .eq("buyer_id", user.id)
    .eq("product_id", productId);
  const { data: existing } = variantId
    ? await existingQuery.eq("variant_id", variantId).maybeSingle()
    : await existingQuery.is("variant_id", null).maybeSingle();

  let line: { id: string; quantity: number };
  if (existing) {
    line = { id: existing.id as string, quantity: (existing.quantity as number) + quantity };
    const { error } = await supabase
      .from("cart_items")
      .update({
        quantity: (existing.quantity as number) + quantity,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id as string)
      .eq("buyer_id", user.id);
    if (error) {
      console.error("addToCart update failed:", error.code, error.message);
      return errState("Could not update your cart. Try again.");
    }
  } else {
    const { data: inserted, error } = await supabase
      .from("cart_items")
      .insert({
        buyer_id: user.id,
        product_id: productId,
        variant_id: variantId ?? null,
        quantity,
      })
      .select("id")
      .single();
    line = { id: (inserted?.id as string | undefined) ?? "", quantity };
    if (error) {
      console.error("addToCart insert failed:", error.code, error.message);
      return errState("Could not add to your cart. Try again.");
    }
  }

  // The cart page shows one shop's cart. Someone who opened this product from a
  // search or a link may still be in another shop: follow the product's shop.
  const jar = await cookies();
  if (jar.get(STORE_COOKIE_NAME)?.value !== shop.slug) {
    jar.set(STORE_COOKIE_NAME, shop.slug, SHOP_COOKIE_OPTIONS);
  }
  revalidatePath("/cart");
  // Analytics must never delay the purchase response; it runs after the
  // response is sent and never throws (best-effort inside).
  after(() =>
    logStorefrontEvent({
      supplierId: product.supplier_id,
      productId,
      event: "cart",
      buyerId: user.id,
    }),
  );
  return {
    ...okState,
    cartCount: await getCartCount(supabase, user.id, shop.id),
    line: variantId ? undefined : line,
  };
}

/**
 * The signed-in buyer's base-product cart lines by product id, so listing
 * cards show a − qty + stepper for products already in the cart.
 */
export async function getMyCartLines(): Promise<Record<string, { id: string; quantity: number }>> {
  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) return {};
  const { data } = await supabase
    .from("cart_items")
    .select("id, product_id, quantity")
    .eq("buyer_id", user.id)
    .is("variant_id", null)
    .limit(500);
  const lines: Record<string, { id: string; quantity: number }> = {};
  for (const row of (data ?? []) as { id: string; product_id: string; quantity: number }[]) {
    lines[row.product_id] = { id: row.id, quantity: Number(row.quantity) };
  }
  return lines;
}

const cartItemSchema = z.object({
  cartItemId: z.string().uuid("Invalid cart item."),
});

const updateQtySchema = cartItemSchema.extend({
  quantity: z.coerce.number().int(),
});

export async function updateCartQty(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const parsed = updateQtySchema.safeParse({
    cartItemId: formData.get("cartItemId"),
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) {
    return errState("Check the quantity and try again.");
  }

  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) {
    return errState("You must be signed in.");
  }

  const { cartItemId, quantity } = parsed.data;

  // Zero or negative removes the line — the table forbids qty < 1.
  if (quantity <= 0) {
    return removeFromCart(_prev, formData);
  }

  const { data: line } = await supabase
    .from("cart_items")
    .select("id, product_id, variant_id")
    .eq("id", cartItemId)
    .eq("buyer_id", user.id)
    .maybeSingle();

  if (!line) {
    return errState("This item is no longer in your cart.");
  }

  const product = await approvedProduct(supabase, line.product_id as string);
  if (!product) {
    return errState("This product is no longer available.");
  }

  let effectiveMoq = product.moq;
  if (line.variant_id) {
    const variant = await variantRow(supabase, line.product_id as string, line.variant_id as string);
    if (!variant) {
      return errState("This variant is no longer available.");
    }
    effectiveMoq = variant.moq ?? product.moq;
  }

  const violation = moqViolation(quantity, effectiveMoq, product.unit);
  if (violation) {
    return errState(violation);
  }

  const { error } = await supabase
    .from("cart_items")
    .update({ quantity, updated_at: new Date().toISOString() })
    .eq("id", cartItemId)
    .eq("buyer_id", user.id);

  if (error) {
    console.error("updateCartQty failed:", error.code, error.message);
    return errState("Could not update your cart. Try again.");
  }

  revalidatePath("/cart");
  return okState;
}

export async function removeFromCart(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const parsed = cartItemSchema.safeParse({
    cartItemId: formData.get("cartItemId"),
  });
  if (!parsed.success) {
    return errState("Invalid cart item.");
  }

  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) {
    return errState("You must be signed in.");
  }

  const { error } = await supabase
    .from("cart_items")
    .delete()
    .eq("id", parsed.data.cartItemId)
    .eq("buyer_id", user.id);

  if (error) {
    console.error("removeFromCart failed:", error.code, error.message);
    return errState("Could not remove the item. Try again.");
  }

  revalidatePath("/cart");
  return { ...okState, cartCount: await getCartCount(supabase, user.id, (await getShopStore()).id) };
}

// ---------------------------------------------------------------------------
// Summary (server-side priced; the minimum-order gate reads this, never the client)
// ---------------------------------------------------------------------------

export type CartSummaryResult = CartSummary & {
  /** Lines dropped because the product/variant became unavailable. */
  unavailableCount: number;
};

type CartItemRow = {
  id: string;
  product_id: string;
  variant_id: string | null;
  quantity: number;
};

type CartProductRow = {
  id: string;
  title: string;
  unit: string;
  moq: number;
  stock_qty: number;
  supplier_id: string;
  gst_rate: number | string | null;
  images: { path: string; sort: number }[] | null;
};

type CartVariantRow = {
  id: string;
  product_id: string;
  label: string;
  moq: number | null;
  stock_qty: number;
};

export async function getCartSummary(
  supabase: SupabaseClient,
  buyerId: string,
  /** Each shop has its own cart and minimum. */
  shop: { id: string; minOrderValue: number },
): Promise<CartSummaryResult> {
  const { data: items } = await supabase
    .from("cart_items")
    .select("id, product_id, variant_id, quantity")
    .eq("buyer_id", buyerId)
    .eq("store_id", shop.id)
    .order("created_at", { ascending: true });

  const rows = (items ?? []) as CartItemRow[];
  if (rows.length === 0) {
    return { lines: [], itemCount: 0, subtotal: 0, meetsMinimum: false, shortfall: shop.minOrderValue, unavailableCount: 0 };
  }

  const productIds = [...new Set(rows.map((r) => r.product_id))];
  const variantIds = [...new Set(rows.map((r) => r.variant_id).filter((v): v is string => !!v))];

  const [{ data: products }, { data: variants }, priceMap] = await Promise.all([
    supabase
      .from("products")
      .select("id, title, unit, moq, stock_qty, supplier_id, gst_rate, images:product_images(path, sort)")
      .in("id", productIds)
      .eq("status", "approved")
      .eq("is_hidden", false),
    variantIds.length > 0
      ? supabase
          .from("product_variants")
          .select("id, product_id, label, moq, stock_qty")
          .in("id", variantIds)
      : Promise.resolve({ data: [] as CartVariantRow[] }),
    fetchCustomerPriceMap(supabase, productIds),
  ]);

  const productMap = new Map(((products ?? []) as CartProductRow[]).map((p) => [p.id, p]));
  const variantMap = new Map(((variants ?? []) as CartVariantRow[]).map((v) => [v.id, v]));

  // Supplier display names via the public verified-only projection (buyers
  // cannot read the companies table directly).
  const supplierNames = new Map<string, string>();
  const supplierIds = [...new Set([...productMap.values()].map((p) => p.supplier_id))];
  if (supplierIds.length > 0) {
    const { data: suppliers } = await supabase
      .from("storefront_suppliers")
      .select("id, business_name")
      .in("id", supplierIds);
    for (const supplier of (suppliers ?? []) as { id: string; business_name: string }[]) {
      supplierNames.set(supplier.id, supplier.business_name);
    }
  }

  const lines: CartLinePricing[] = [];
  let unavailableCount = 0;

  for (const row of rows) {
    const product = productMap.get(row.product_id);
    if (!product) {
      unavailableCount += 1; // hidden, unapproved, or deleted
      continue;
    }
    const pricing = priceMap.get(row.product_id);
    if (!pricing) {
      unavailableCount += 1;
      continue;
    }

    let variant: CartVariantRow | undefined;
    if (row.variant_id) {
      variant = variantMap.get(row.variant_id);
      if (!variant) {
        unavailableCount += 1; // variant deleted
        continue;
      }
    }

    const images = [...(product.images ?? [])].sort((a, b) => a.sort - b.sort);
    lines.push({
      cartItemId: row.id,
      productId: product.id,
      variantId: variant?.id ?? null,
      title: variant ? `${product.title} — ${variant.label}` : product.title,
      unit: product.unit,
      moq: variant?.moq ?? product.moq,
      stockQty: variant?.stock_qty ?? product.stock_qty,
      quantity: row.quantity,
      imagePath: images[0]?.path ?? null,
      supplierId: product.supplier_id,
      supplierName: supplierNames.get(product.supplier_id) ?? "Unknown store",
      gstRate: product.gst_rate == null ? null : Number(product.gst_rate),
    });
  }

  const summary = summarizeCart(
    lines,
    (line) => priceForQuantity(priceMap.get(line.productId) ?? null, line.variantId, line.quantity),
    shop.minOrderValue,
  );

  return { ...summary, unavailableCount };
}

/** Distinct lines in the buyer's cart, for the header badge. */
/** Items in one shop's cart (the header badge shows the shop being browsed). */
export async function getCartCount(supabase: SupabaseClient, buyerId: string, storeId: string): Promise<number> {
  const { count } = await supabase
    .from("cart_items")
    .select("id", { count: "exact", head: true })
    .eq("buyer_id", buyerId)
    .eq("store_id", storeId);
  return count ?? 0;
}

/** Applied coupon codes by supplier, for hydrating the cart on load. */
export async function getCartCoupons(
  supabase: SupabaseClient,
  buyerId: string,
): Promise<Record<string, string>> {
  const { data } = await supabase
    .from("cart_coupons")
    .select("supplier_id, code")
    .eq("buyer_id", buyerId);
  const map: Record<string, string> = {};
  for (const row of (data ?? []) as { supplier_id: string; code: string }[]) {
    map[row.supplier_id] = row.code;
  }
  return map;
}

/** Persist an applied code (upsert — one code per store). Best-effort. */
export async function saveCartCoupon(supplierId: string, rawCode: string): Promise<void> {
  try {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    const supabase = await createClient();
    const user = await getSessionUser(supabase);
    if (!user) return;
    const { error } = await supabase.from("cart_coupons").upsert(
      { buyer_id: user.id, supplier_id: supplierId, code },
      { onConflict: "buyer_id,supplier_id" },
    );
    if (error) {
      console.error("saveCartCoupon failed:", error.code, error.message);
    }
  } catch (error) {
    console.error("saveCartCoupon failed:", error);
  }
}

/** Drop a persisted code. Best-effort. */
export async function clearCartCoupon(supplierId: string): Promise<void> {
  try {
    const supabase = await createClient();
    const user = await getSessionUser(supabase);
    if (!user) return;
    const { error } = await supabase
      .from("cart_coupons")
      .delete()
      .eq("buyer_id", user.id)
      .eq("supplier_id", supplierId);
    if (error) {
      console.error("clearCartCoupon failed:", error.code, error.message);
    }
  } catch (error) {
    console.error("clearCartCoupon failed:", error);
  }
}

// ---------------------------------------------------------------------------
// Coupon quotes (read-only; checkout revalidates before writing orders)
// ---------------------------------------------------------------------------

export type CouponQuote =
  | { ok: true; code: string; discount: number; description: string }
  | { ok: false; message: string };

/**
 * Validate a coupon code against one supplier's lines in the buyer's cart.
 * The group subtotal is recomputed server-side — never trusted from the
 * client. A supplier with no lines in this cart is rejected, so codes
 * cannot be probed against stores the buyer is not buying from.
 */
export async function quoteCoupon(supplierId: string, rawCode: string): Promise<CouponQuote> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { ok: false, message: "Enter a coupon code." };
  }

  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) {
    return { ok: false, message: "You must be signed in." };
  }

  const summary = await getCartSummary(supabase, user.id, await getShopStore());
  const groupSubtotal = summary.lines
    .filter((line) => line.supplierId === supplierId)
    .reduce((sum, line) => sum + line.lineTotal, 0);
  if (groupSubtotal <= 0) {
    return { ok: false, message: "No items from this store in your cart." };
  }

  // Exact (store, code) lookup through an RPC: buyers can't list coupons
  // (RLS-POLICIES.md R-2). Inactive and unknown codes look the same.
  const { data } = await supabase.rpc("lookup_active_coupons", {
    p_supplier_ids: [supplierId],
    p_codes: [code],
  });
  const match = ((data ?? []) as CouponRule[])[0];
  if (!match) {
    return { ok: false, message: "This code is not valid for this store." };
  }
  const coupon = match;

  const result = validateCouponForOrder(coupon, groupSubtotal);
  if (!result.ok) {
    return { ok: false, message: result.reason };
  }

  let freeProductTitle: string | null = null;
  if (coupon.free_product_id) {
    const { data: product } = await supabase
      .from("products")
      .select("title")
      .eq("id", coupon.free_product_id)
      .maybeSingle();
    freeProductTitle = (product?.title as string | undefined) ?? null;
  }

  return {
    ok: true,
    code: coupon.code,
    discount: result.discount,
    description: describeCoupon(coupon, freeProductTitle),
  };
}
