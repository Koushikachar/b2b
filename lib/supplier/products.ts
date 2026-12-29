import { z } from "zod";
import { isSupportedImageType, sniffImageType } from "@/lib/storage";
import {
  DESCRIPTION_MAX_HTML_CHARS,
  DESCRIPTION_MIN_TEXT_CHARS,
  MAX_SEO_DESCRIPTION_CHARS,
  MAX_SEO_TITLE_CHARS,
  plainTextLength,
} from "@/lib/supplier/rich-text";

export const PRODUCT_UNITS = ["pcs", "kg", "box", "mtr", "ltr", "pack"] as const;
export const PRODUCT_GST_RATES = [0, 3, 5, 12, 18, 28] as const;
export const PRODUCT_STATUSES = ["draft", "pending", "approved", "rejected"] as const;

export const MAX_PRODUCT_IMAGES = 20;
/** New photos per save, so one request stays under next.config's 20 MB body limit. */
export const MAX_NEW_IMAGES_PER_SAVE = 8;
export const MIN_PRODUCT_IMAGES = 3;
export const MAX_PRODUCT_IMAGE_BYTES = 2 * 1024 * 1024;
/** Identify the staged bytes independently of name, size and modification time. */
export async function productImageDigest(file: File): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function savedImageDigest(path: string) {
  return /_sha256-([a-f0-9]{64})\./.exec(path)?.[1];
}

export function savedImageDigests(paths: string[]): Set<string> {
  const hashes = new Set<string>();
  for (const path of paths) {
    const digest = savedImageDigest(path);
    if (digest) hashes.add(digest);
  }
  return hashes;
}

export const MAX_VARIANTS = 200;

export const PRIMARY_IMAGE_EXISTING_PREFIX = "existing:";
export const PRIMARY_IMAGE_NEW_PREFIX = "new:";

export function existingImageKey(path: string): string {
  return `${PRIMARY_IMAGE_EXISTING_PREFIX}${path}`;
}

export function stagedImageKey(index: number): string {
  return `${PRIMARY_IMAGE_NEW_PREFIX}${index}`;
}

export function stagedImageIndex(key: string | null | undefined): number | null {
  const value = key?.trim() ?? "";
  if (!value.startsWith(PRIMARY_IMAGE_NEW_PREFIX)) return null;
  const index = Number(value.slice(PRIMARY_IMAGE_NEW_PREFIX.length));
  return Number.isInteger(index) && index >= 0 ? index : null;
}

export function resolvePrimaryImagePath(
  token: string | null | undefined,
  existingPaths: string[],
  newPaths: string[],
): string | null {
  const value = token?.trim() ?? "";
  if (value === "") return null;

  if (value.startsWith(PRIMARY_IMAGE_EXISTING_PREFIX)) {
    const path = value.slice(PRIMARY_IMAGE_EXISTING_PREFIX.length);
    return existingPaths.includes(path) ? path : null;
  }

  if (value.startsWith(PRIMARY_IMAGE_NEW_PREFIX)) {
    const index = Number(value.slice(PRIMARY_IMAGE_NEW_PREFIX.length));
    if (!Number.isInteger(index) || index < 0 || index >= newPaths.length) return null;
    return newPaths[index];
  }

  return null;
}

export function orderImagePaths(paths: string[], primaryPath: string | null): string[] {
  if (!primaryPath || !paths.includes(primaryPath)) return paths;
  return [primaryPath, ...paths.filter((path) => path !== primaryPath)];
}

/**
 * Final image order from the supplier's drag-and-drop arrangement. `keys` are
 * gallery keys (`existing:<path>` / `new:<index>`) in display order; any path
 * the keys do not mention keeps its natural position after the listed ones.
 */
export function orderImagesByKeys(
  keys: string[],
  existingPaths: string[],
  newPaths: string[],
): string[] {
  const ordered: string[] = [];
  for (const key of keys) {
    const path = resolvePrimaryImagePath(key, existingPaths, newPaths);
    if (path && !ordered.includes(path)) ordered.push(path);
  }
  for (const path of [...existingPaths, ...newPaths]) {
    if (!ordered.includes(path)) ordered.push(path);
  }
  return ordered;
}

export function parseImageOrder(raw: FormDataEntryValue | null): string[] {
  if (typeof raw !== "string" || raw.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

/** Server-generated SKU for listings where the supplier left SKU blank. */
export function generateSku(prefix = "D2H"): string {
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase();
  return `${prefix}-${id}`;
}

// Lives in lib/format (dependency-free, safe for client bundles).
export { discountPercent } from "@/lib/format";

// SEO size constants live in rich-text.ts (imported by client + tests).
export {
  MAX_SEO_TITLE_CHARS,
  MAX_SEO_DESCRIPTION_CHARS,
  SEO_TITLE_RECOMMENDED_CHARS,
  SEO_DESCRIPTION_RECOMMENDED_CHARS,
} from "@/lib/supplier/rich-text";

const YOUTUBE_ID_RE = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

export function extractYoutubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.trim().match(YOUTUBE_ID_RE);
  return m?.[1] ?? null;
}

export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

export function youtubeThumbUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export async function validateProductImageFile(file: File | null): Promise<string | null> {
  if (!file || file.size === 0) return null;
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
    return "Each image must be under 2 MB.";
  }
  const detected = await sniffImageType(file);
  if (!isSupportedImageType(detected)) {
    return "Only JPG, PNG or WEBP images are allowed.";
  }
  return null;
}

export const priceSlabSchema = z.object({
  min_qty: z.coerce.number().int().min(1, "Min qty must be at least 1."),
  price: z.coerce.number().positive("Slab price must be positive."),
});

/** Treat blank form values as "not provided" before numeric coercion. */
const emptyToNull = (value: unknown) =>
  value === undefined || (typeof value === "string" && value.trim() === "") ? null : value;

// Same limits in the database: replace_product_variants and validate_product_for_approval.
const SKU_RE = /^[A-Z0-9-_]{3,500}$/i;
const SKU_MESSAGE = "SKU: 3-500 chars, letters/numbers/-/_ .";

/** Optional SKU: blank means "generate one for me". */
const optionalSku = z
  .preprocess((v) => (typeof v === "string" ? v : ""), z.string().trim())
  .refine((v) => v === "" || SKU_RE.test(v), SKU_MESSAGE);

export const productVariantSchema = z.object({
  label: z.string().trim().min(2, "Variant label is required."),
  attr_key: z.string().trim().max(40).optional().default(""),
  attr_value: z.string().trim().max(40).optional().default(""),
  /** Multi-attribute combinations (e.g. { Size: "M", Colour: "Red" }). */
  attrs: z.record(z.string().trim().max(40), z.string().trim().max(40)).optional(),
  seller_sku: optionalSku,
  price: z.coerce.number().positive("Variant price must be positive."),
  moq: z.coerce.number().int().min(1).optional().nullable(),
  stock_qty: z.coerce.number().int().min(0).default(0),
});

const optionalPositiveInt = (message: string) =>
  z.preprocess(emptyToNull, z.coerce.number().int().min(1, message).nullable());

const optionalPositiveNumber = (message: string) =>
  z.preprocess(emptyToNull, z.coerce.number().positive(message).nullable());

export const productSchema = z.object({
  title: z.string().trim().min(10, "Title needs at least 10 characters.").max(140),
  category_id: z.string().uuid("Pick a category."),
  // Optional second category (the product shows in both).
  secondary_category_id: z.preprocess(
    emptyToNull,
    z.string().uuid("Pick a valid second category.").nullable().default(null),
  ),
  seller_sku: optionalSku,
  hsn_code: z
    .preprocess((v) => (typeof v === "string" ? v : ""), z.string().trim())
    .refine((v) => v === "" || /^\d{4,8}$/.test(v), "HSN must be 4-8 digits."),
  gst_rate: z.preprocess(
    emptyToNull,
    z.coerce
      .number()
      .refine((v) => (PRODUCT_GST_RATES as readonly number[]).includes(v), "Pick a valid GST rate.")
      .nullable(),
  ),
  carton_units: optionalPositiveInt("Units per carton must be at least 1."),
  carton_dimensions: z
    .string()
    .trim()
    .max(100, "Carton dimensions must be 100 characters or fewer.")
    .optional()
    .default(""),
  carton_weight_kg: optionalPositiveNumber("Carton weight must be positive."),
  description: z
    .string()
    .trim()
    .min(1, "Description is required.")
    .max(DESCRIPTION_MAX_HTML_CHARS)
    .refine(
      (v) => plainTextLength(v) >= DESCRIPTION_MIN_TEXT_CHARS,
      `Description needs at least ${DESCRIPTION_MIN_TEXT_CHARS} characters of text.`,
    ),
  // Optional in the form; the column defaults to 'pcs'.
  unit: z.preprocess((v) => emptyToNull(v) ?? "pcs", z.enum(PRODUCT_UNITS)),
  price_per_unit: z.coerce.number().positive("Price must be positive."),
  mrp: optionalPositiveNumber("MRP must be positive."),
  negotiable: z.coerce.boolean().default(false),
  is_winning: z.coerce.boolean().default(false),
  is_hot_selling: z.coerce.boolean().default(false),
  packaging_details: z.string().trim().max(1000).optional().default(""),
  warranty_return: z.string().trim().max(1000).optional().default(""),
  youtube_url: z
    .string()
    .trim()
    .max(200)
    .optional()
    .default("")
    .refine(
      (v) => v === "" || extractYoutubeId(v) !== null,
      "Enter a valid YouTube link (watch / youtu.be / embed / shorts).",
    ),
  seo_title: z.string().trim().max(MAX_SEO_TITLE_CHARS).optional().default(""),
  seo_description: z.string().trim().max(MAX_SEO_DESCRIPTION_CHARS).optional().default(""),
});

export type ProductInput = z.input<typeof productSchema>;
export type ProductValues = z.output<typeof productSchema>;
export type ProductVariantValues = z.output<typeof productVariantSchema>;

export const PRODUCT_STEP_FIELDS = [
  ["title", "category_id", "seller_sku", "hsn_code", "gst_rate", "carton_units", "carton_dimensions", "carton_weight_kg", "description"],
  ["unit", "price_per_unit", "mrp", "negotiable"],
  ["packaging_details", "warranty_return", "youtube_url"],
] as const;

export const productStepSchemas = [
  productSchema.pick({
    title: true,
    category_id: true,
    seller_sku: true,
    hsn_code: true,
    gst_rate: true,
    carton_units: true,
    carton_dimensions: true,
    carton_weight_kg: true,
    description: true,
  }),
  productSchema.pick({
    unit: true,
    price_per_unit: true,
    mrp: true,
    negotiable: true,
  }),
  productSchema.pick({ packaging_details: true, warranty_return: true, youtube_url: true }),
] as const;
