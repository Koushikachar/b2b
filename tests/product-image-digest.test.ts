import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { optimizeImageUpload } from "@/lib/image-optimize";
import { matchesLegacyImage } from "@/lib/supplier/product-image-upload";
import { expect, it } from "vitest";
import { productImageDigest, savedImageDigests } from "@/lib/supplier/products";

it("recognizes renamed images while allowing distinct photos with matching metadata", async () => {
  const photo = (bytes: string, name = "photo.jpg") => new File([bytes], name, { lastModified: 100 });
  const hash = await productImageDigest(photo("abc"));
  const saved = savedImageDigests(["owner/product_uuid_sha256-" + hash + ".webp", "old/photo.jpg"]);
  expect(saved.has(await productImageDigest(photo("abc", "copy.jpg")))).toBe(true);
  expect(saved.has(await productImageDigest(photo("xyz")))).toBe(false);
});

it("recognizes an older photo saved as optimized WebP when the original PNG is added again", async () => {
  const bytes = await sharp({ create: { width: 24, height: 24, channels: 3, background: "blue" } }).png().toBuffer();
  const file = new File([new Uint8Array(bytes)], "copy.png", { type: "image/png" });
  const optimized = await optimizeImageUpload(file);
  const data = new Blob([new Uint8Array(optimized.buffer)]);
  const client = { storage: { from: () => ({ download: async () => ({ data }) }) } } as unknown as SupabaseClient;
  expect(await matchesLegacyImage(client, ["old.webp"], [file], new Map())).toBe(true);
  expect(await matchesLegacyImage(client, [], [file], new Map())).toBe(false);
});
