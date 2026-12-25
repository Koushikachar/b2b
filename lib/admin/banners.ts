"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/guard";
import { isSupportedImageType, sniffImageType } from "@/lib/storage";
import { BANNER_MAX_HEIGHT, BANNER_OUTPUT_WIDTH } from "./banner-images";
import { BANNER_SLOTS, isPackageTile, type BannerSlot } from "./banner-slots";

export type BannerActionState = {
  ok: boolean;
  message: string;
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const linkUrlSchema = z
  .string()
  .trim()
  .refine(
    (value) => {
      if (value === "") return true;
      if (value.startsWith("/")) return true;
      try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
      } catch {
        return false;
      }
    },
    "Link must be an absolute http(s) URL or an internal path starting with /.",
  )
  .optional()
  .or(z.literal(""));

const baseSchema = z.object({
  slot: z.enum(BANNER_SLOTS),
  title: z
    .string()
    .trim()
    .max(80, "Keep the title under 80 characters.")
    .optional(),
  subtitle: z
    .string()
    .trim()
    .max(160, "Keep the subtitle under 160 characters.")
    .optional(),
  link_url: linkUrlSchema,
});

/** A Package tile without a name or a link would be a photo that says and does nothing. */
function tileProblem(data: z.infer<typeof baseSchema>): string | null {
  if (!isPackageTile(data.slot) || (data.title && data.link_url)) return null;
  return "A Package tile needs a title and a link.";
}

function normalizeInput(formData: FormData) {
  return {
    slot: formData.get("slot") ?? "",
    title: formData.get("title") ?? "",
    subtitle: formData.get("subtitle") ?? "",
    link_url: formData.get("link_url") ?? "",
  };
}

async function validateImage(file: File | null, required: boolean): Promise<string | null> {
  if (!file || file.size === 0) {
    return required ? "An image is required." : null;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Image must be under 5 MB.";
  }
  const detected = await sniffImageType(file);
  if (!isSupportedImageType(detected)) {
    return "Only JPG, PNG or WEBP images are allowed.";
  }
  return null;
}

/**
 * Banners keep their own shape: the storefront shows any shape whole (blurred
 * fill around it where the slot differs), so nothing is cropped here. Decoding
 * and re-encoding still means a direct request to the action can only store a
 * clean JPEG of bounded size.
 */
async function uploadImage(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  bannerId: string,
  file: File,
  slot: BannerSlot,
): Promise<string> {
  let output: Buffer;
  try {
    const input = Buffer.from(await file.arrayBuffer());
    output = await sharp(input)
      .rotate()
      .resize(BANNER_OUTPUT_WIDTH, BANNER_MAX_HEIGHT, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 90, progressive: true, mozjpeg: true })
      .toBuffer();
  } catch (err) {
    console.error("uploadImage decode failed:", err);
    throw new Error("Could not read the image. Try a different file.");
  }

  const path = `${bannerId}/${Date.now()}_${slot}.jpg`;
  const { error } = await supabase.storage
    .from("banners")
    .upload(path, output, {
      contentType: "image/jpeg",
      cacheControl: "31536000",
      upsert: false,
    });
  if (error) {
    throw new Error("Could not upload the image. Try again.");
  }
  return path;
}

function revalidateBanners() {
  revalidatePath("/admin/dashboard/banners");
  revalidatePath("/core");
  revalidatePath("/package");
  // Immediate, so the admin sees the new banner on the next page load.
  updateTag("banners");
}

export async function createBanner(
  _prevState: BannerActionState,
  formData: FormData,
): Promise<BannerActionState | never> {
  const { supabase } = await requireAdmin();
  const parsed = baseSchema.safeParse(normalizeInput(formData));
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Check the form and try again.",
    };
  }

  const problem = tileProblem(parsed.data);
  if (problem) return { ok: false, message: problem };

  const value = formData.get("image");
  const file = value instanceof File && value.size > 0 ? value : null;
  const fileError = await validateImage(file, true);
  if (fileError || !file) {
    return { ok: false, message: fileError ?? "An image is required." };
  }

  const { data: row, error: insertError } = await supabase
    .from("home_banners")
    .insert({
      slot: parsed.data.slot,
      title: parsed.data.title?.trim() || null,
      subtitle: parsed.data.subtitle?.trim() || null,
      link_url: parsed.data.link_url?.trim() || null,
      image_path: "pending",
      is_active: true,
    })
    .select("id")
    .single();

  if (insertError || !row) {
    console.error("createBanner failed:", insertError);
    return { ok: false, message: "Could not save. Try again." };
  }

  try {
    const path = await uploadImage(supabase, row.id, file, parsed.data.slot);
    const { error: pathError } = await supabase
      .from("home_banners")
      .update({ image_path: path })
      .eq("id", row.id);
    if (pathError) {
      throw pathError;
    }
  } catch (err) {
    console.error("createBanner image failed:", err);
    await supabase.from("home_banners").delete().eq("id", row.id);
    return { ok: false, message: "Could not upload the image. Try again." };
  }

  revalidateBanners();
  redirect("/admin/dashboard/banners");
}

const idSchema = z.object({
  id: z.string().uuid("Invalid banner."),
});

export async function toggleBanner(
  _prevState: BannerActionState,
  formData: FormData,
): Promise<BannerActionState | never> {
  const { supabase } = await requireAdmin();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) {
    return { ok: false, message: "Invalid banner." };
  }

  const { data: row } = await supabase
    .from("home_banners")
    .select("id, is_active")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!row) {
    return { ok: false, message: "Banner not found." };
  }

  const { error } = await supabase
    .from("home_banners")
    .update({ is_active: !row.is_active })
    .eq("id", row.id);
  if (error) {
    console.error("toggleBanner failed:", error);
    return { ok: false, message: "Could not update. Try again." };
  }

  revalidateBanners();
  redirect("/admin/dashboard/banners");
}

export async function deleteBanner(
  _prevState: BannerActionState,
  formData: FormData,
): Promise<BannerActionState | never> {
  const { supabase } = await requireAdmin();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) {
    return { ok: false, message: "Invalid banner." };
  }

  const { data: row } = await supabase
    .from("home_banners")
    .select("id, image_path")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!row) {
    return { ok: false, message: "Banner not found." };
  }

  const { error } = await supabase.from("home_banners").delete().eq("id", row.id);
  if (error) {
    console.error("deleteBanner failed:", error);
    return { ok: false, message: "Could not delete. Try again." };
  }
  if (row.image_path && row.image_path !== "pending") {
    await supabase.storage.from("banners").remove([row.image_path]);
  }

  revalidateBanners();
  redirect("/admin/dashboard/banners");
}

/**
 * "Reset to default design": remove every banner (and its stored image) in a
 * home-page tile slot, so the storefront shows its built-in design again.
 */
export async function resetBannerSlot(
  _prevState: BannerActionState,
  formData: FormData,
): Promise<BannerActionState | never> {
  const { supabase } = await requireAdmin();
  const slot = z.enum(BANNER_SLOTS).safeParse(formData.get("slot"));
  if (!slot.success) return { ok: false, message: "Invalid slot." };

  const { data: rows, error: readError } = await supabase
    .from("home_banners")
    .select("id, image_path")
    .eq("slot", slot.data);
  if (readError) {
    console.error("resetBannerSlot read failed:", readError);
    return { ok: false, message: "Could not reset. Try again." };
  }
  if (!rows || rows.length === 0) return { ok: true, message: "Already using the default design." };

  const { error } = await supabase.from("home_banners").delete().eq("slot", slot.data);
  if (error) {
    console.error("resetBannerSlot failed:", error);
    return { ok: false, message: "Could not reset. Try again." };
  }
  const paths = rows.map((row) => row.image_path as string).filter((path) => path && path !== "pending");
  if (paths.length > 0) await supabase.storage.from("banners").remove(paths);

  revalidateBanners();
  redirect("/admin/dashboard/banners");
}

const updateSchema = baseSchema.extend({ id: z.string().uuid() });

export async function updateBanner(
  _prevState: BannerActionState,
  formData: FormData,
): Promise<BannerActionState | never> {
  const { supabase } = await requireAdmin();
  const parsed = updateSchema.safeParse({
    ...normalizeInput(formData),
    id: formData.get("id"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Check the form and try again.",
    };
  }

  const problem = tileProblem(parsed.data);
  if (problem) return { ok: false, message: problem };

  const value = formData.get("image");
  const file = value instanceof File && value.size > 0 ? value : null;
  const fileError = await validateImage(file, false);
  if (fileError) {
    return { ok: false, message: fileError };
  }

  const { data: row } = await supabase
    .from("home_banners")
    .select("id, image_path, is_active")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!row) {
    return { ok: false, message: "Banner not found." };
  }

  let imagePath = row.image_path;
  let oldImagePath: string | null = null;
  if (file) {
    try {
      imagePath = await uploadImage(supabase, row.id, file, parsed.data.slot);
      oldImagePath = row.image_path;
    } catch (err) {
      console.error("updateBanner image failed:", err);
      return { ok: false, message: "Could not upload the image. Try again." };
    }
  }

  const { error } = await supabase
    .from("home_banners")
    .update({
      slot: parsed.data.slot,
      title: parsed.data.title?.trim() || null,
      subtitle: parsed.data.subtitle?.trim() || null,
      link_url: parsed.data.link_url?.trim() || null,
      image_path: imagePath,
      is_active: row.is_active,
    })
    .eq("id", row.id);

  if (error) {
    console.error("updateBanner failed:", error);
    return { ok: false, message: "Could not save. Try again." };
  }

  if (oldImagePath && oldImagePath !== "pending") {
    await supabase.storage.from("banners").remove([oldImagePath]);
  }

  revalidateBanners();
  redirect("/admin/dashboard/banners");
}