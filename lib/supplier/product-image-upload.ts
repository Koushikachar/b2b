import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { productImageDigest } from "@/lib/supplier/products";
import { optimizeImageUpload, type OptimizedImage } from "@/lib/image-optimize";

/** Storage bucket that holds every product image. */
export const PRODUCT_IMAGE_BUCKET = "product_images";

/** Older paths have no source fingerprint. Compare their stored bytes only on edits adding photos. */
export async function matchesLegacyImage(
  supabase: SupabaseClient,
  paths: string[],
  files: File[],
  prepared: Map<File, OptimizedImage>,
): Promise<boolean> {
  if (!files.length || !paths.length) return false;
  const hashes = new Set<string>();
  await Promise.all(paths.map(async (path) => {
    const { data } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).download(path);
    if (data) hashes.add(createHash("sha256").update(new Uint8Array(await data.arrayBuffer())).digest("hex"));
  }));
  if (!hashes.size) return false;
  const matches = await Promise.all(files.map(async (file) => {
    if (hashes.has(await productImageDigest(file))) return true;
    // Reuse this work for the upload. The uploader handles unsupported formats.
    const optimized = await optimizeImageUpload(file).catch(() => null);
    if (!optimized) return false;
    prepared.set(file, optimized);
    return hashes.has(createHash("sha256").update(optimized.buffer).digest("hex"));
  }));
  return matches.some(Boolean);
}

/**
 * Compress and upload one product image. Shared by the single-product form and
 * the CSV importer so both store exactly the same file shape.
 */
export async function uploadProductImage(
  supabase: SupabaseClient,
  userId: string,
  productId: string,
  file: File,
  folder: string | null = null,
  prepared?: OptimizedImage,
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const uniqueName = crypto.randomUUID() + "_sha256-" + await productImageDigest(file);

  // Compress at upload time so storage stays small. Fall back to the original
  // file if optimization fails, so uploads never break.
  let body: Buffer | File = file;
  let contentType = file.type || "application/octet-stream";
  let extension = safeName.includes(".") ? safeName.split(".").pop()! : "bin";
  try {
    // Defaults: high-quality 2560px master (see lib/image-optimize.ts).
    const optimized = prepared ?? await optimizeImageUpload(file);
    body = optimized.buffer;
    contentType = optimized.contentType;
    extension = optimized.extension;
  } catch (err) {
    console.error("product image optimization failed, uploading original:", err);
  }

  const path = folder
    ? `${userId}/${folder}/${productId}_${uniqueName}.${extension}`
    : `${userId}/${productId}_${uniqueName}.${extension}`;
  const { error } = await supabase.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .upload(path, body, { contentType, upsert: false });
  if (error) throw new Error("Could not upload product image. Try again.");
  return path;
}

/** Best-effort storage cleanup; callers never fail because of it. */
export async function removeStoredPaths(
  supabase: SupabaseClient,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await supabase.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .remove(paths);
  if (error) {
    console.error("storage cleanup failed:", error);
  }
}
