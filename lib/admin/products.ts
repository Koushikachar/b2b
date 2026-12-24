"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/guard";
import { CATALOGUE_TAGS } from "@/lib/catalogue-tags";
import type { AdminActionState } from "@/lib/admin/actions";

const idSchema = z.object({ id: z.string().uuid("Invalid product.") });

export async function unpublishProduct(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const { supabase } = await requireAdmin();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { ok: false, message: "Invalid product." };

  const { data: product } = await supabase
    .from("products")
    .select("status")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!product) return { ok: false, message: "Product not found." };
  if (product.status !== "approved") {
    return { ok: false, message: "Only live products can be taken down." };
  }

  const { error } = await supabase.rpc("unpublish_product", {
    p_product_id: parsed.data.id,
  });

  if (error) {
    console.error("unpublishProduct failed:", error);
    return { ok: false, message: error.message || "Could not take down. Try again." };
  }
  revalidatePath("/admin/dashboard/products");
  revalidatePath(`/admin/dashboard/products/${parsed.data.id}`);
  revalidatePath("/supplier/dashboard/products");
  for (const tag of CATALOGUE_TAGS) updateTag(tag);
  revalidatePath("/products");
  revalidatePath(`/products/${parsed.data.id}`);
  revalidatePath("/core");
  return { ok: true, message: "Product taken down. The supplier can edit it and resubmit to relist." };
}