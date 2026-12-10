"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthUser } from "@/lib/auth/session";
import { getSupplierContext } from "@/lib/auth/guard";
import { canAccess } from "@/lib/supplier/permissions";

export type DeliveryVideoResult = { ok: boolean; message: string };

const PAGE = "/supplier/dashboard/products/delivery-videos";
// <company id>/<random id>.<video extension>, exactly what the uploader writes.
const SOURCE_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(mp4|mov|m4v|webm|mkv|3gp)$/;

async function memberCompany() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  const ctx = user ? await getSupplierContext(supabase, user.id) : null;
  return ctx && canAccess(ctx.role, "products") ? { supabase, userId: user!.id, companyId: ctx.companyId } : null;
}

/** After the browser has put the original in the inbox: queue it for editing. */
export async function queueDeliveryVideo(sourcePath: string): Promise<DeliveryVideoResult> {
  const member = await memberCompany();
  if (!member) return { ok: false, message: "Sign in again to continue." };
  if (!SOURCE_RE.test(sourcePath) || !sourcePath.startsWith(`${member.companyId}/`)) {
    return { ok: false, message: "That upload could not be found. Try again." };
  }
  const { error } = await member.supabase.from("delivery_videos").insert({
    company_id: member.companyId,
    uploaded_by: member.userId,
    source_path: sourcePath,
  });
  if (error) {
    console.error("queueDeliveryVideo failed:", error.code, error.message);
    return { ok: false, message: "Could not add the video. Try again." };
  }
  revalidatePath(PAGE);
  return { ok: true, message: "Uploaded. We're editing it into a 1-minute clip with music; it appears here in a few minutes." };
}

/** Remove one of the company's videos from the site, with its files. */
export async function deleteDeliveryVideo(id: string): Promise<DeliveryVideoResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "Unknown video." };
  const member = await memberCompany();
  if (!member) return { ok: false, message: "Sign in again to continue." };

  const { data: row } = await member.supabase
    .from("delivery_videos")
    .select("id, source_path, video_path, poster_path")
    .eq("id", id)
    .eq("company_id", member.companyId)
    .maybeSingle();
  if (!row) return { ok: false, message: "Unknown video." };

  const { error } = await member.supabase.from("delivery_videos").delete().eq("id", id).eq("company_id", member.companyId);
  if (error) {
    console.error("deleteDeliveryVideo failed:", error.code, error.message);
    return { ok: false, message: "Could not delete the video. Try again." };
  }
  // Files: members may not touch the buckets directly, so the server removes them.
  const admin = createAdminClient();
  const published = [row.video_path, row.poster_path].filter((p): p is string => Boolean(p));
  if (published.length) await admin.storage.from("delivery_videos").remove(published);
  if (row.source_path) await admin.storage.from("delivery_video_inbox").remove([row.source_path]);
  revalidatePath(PAGE);
  return { ok: true, message: "Video deleted." };
}
