import { useState } from "react";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { FormSection } from "@/components/dashboard/form-section";
import { cn } from "cn";
import dynamic from "next/dynamic";
import {
  DESCRIPTION_MIN_TEXT_CHARS,
  plainTextLength,
} from "@/lib/supplier/rich-text";
import { PRODUCT_GST_RATES, PRODUCT_UNITS, discountPercent } from "@/lib/supplier/products";
import { customerPrice } from "@/lib/pricing";
import type { CategoryOption, FieldErrorHelpers } from "./product-form-types";

const RichTextEditor = dynamic(
  () => import("./rich-text-editor").then((m) => m.RichTextEditor),
  { ssr: false },
);

const WEIGHT_UNITS = ["mg", "g", "kg"] as const;
type WeightUnit = (typeof WEIGHT_UNITS)[number];
const KG_PER_UNIT: Record<WeightUnit, number> = { mg: 0.000001, g: 0.001, kg: 1 };

/** Typed weight in `unit` → kg string for the form ("" when blank/invalid). */
function toKg(raw: string, unit: WeightUnit): string {
  const n = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(n) || n <= 0) return raw.trim() === "" ? "" : raw;
  return String(Number((n * KG_PER_UNIT[unit]).toFixed(6)));
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function ProductInformationSection({
  packageStore = false,
  marginPct,
  categories,
  invalidFor,
  errorFor,
  formValues,
  onValueChange,
  skuDuplicate,
}: {
  packageStore?: boolean;
  /** This shop's margin: buy price = base price + margin. null: no margin, base price only (Dropship). */
  marginPct: number | null;
  categories: CategoryOption[];
  invalidFor: FieldErrorHelpers["invalidFor"];
  errorFor: FieldErrorHelpers["errorFor"];
  formValues: Map<string, string>;
  onValueChange: (key: string, value: string) => void;
  skuDuplicate?: boolean | null;
}) {
  const v = (key: string): string => formValues.get(key) ?? "";
  const buyPrice = customerPrice(Number(v("price_per_unit")), marginPct ?? 0);
  const mrpValue = Number(v("mrp"));
  const mrpOff = discountPercent(mrpValue > 0 ? mrpValue : null, buyPrice);
  const descriptionLength = plainTextLength(v("description"));
  // Weight: typed value + unit, converted to kg for the hidden field. Saved
  // products start in kg (carton_weight_input is unset until the first edit).
  const weightUnit = (WEIGHT_UNITS as readonly string[]).includes(v("carton_weight_unit"))
    ? (v("carton_weight_unit") as WeightUnit)
    : "kg";
  const weightInput = formValues.has("carton_weight_input") ? v("carton_weight_input") : v("carton_weight_kg");
  const weightKg = toKg(weightInput, weightUnit);

  const [touched, setTouched] = useState<Set<string>>(new Set());
  const touch = (id: string) =>
    setTouched((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));

  const title = v("title").trim();
  const titleError =
    title === ""
      ? touched.has("title")
        ? "Required."
        : null
      : title.length < 10
        ? "Title needs at least 10 characters."
        : null;

  const category = v("category_id").trim();
  const categoryError =
    category === "" ? (touched.has("category_id") ? "Required." : null) : null;

  const sku = v("seller_sku").trim();
  const skuError =
    sku === ""
      ? touched.has("seller_sku")
        ? "Required."
        : null
      : !/^[A-Za-z0-9-_]{3,500}$/i.test(sku)
        ? "SKU: 3–500 chars, letters/numbers/-/_ ."
        : null;

  const hsn = v("hsn_code").trim();
  const hsnError =
    hsn === ""
      ? touched.has("hsn_code")
        ? "Required."
        : null
      : !/^\d{4,8}$/.test(hsn)
        ? "HSN must be 4–8 digits."
        : null;

  const gst = v("gst_rate").trim();
  const gstError =
    gst === "" ? (touched.has("gst_rate") ? "Required." : null) : null;

  const priceRaw = v("price_per_unit").trim();
  const price = Number(priceRaw);
  const priceError =
    priceRaw === ""
      ? touched.has("price_per_unit")
        ? "Required."
        : null
      : !Number.isFinite(price) || price <= 0
        ? "Price must be positive."
        : null;

  const descError =
    descriptionLength === 0
      ? touched.has("description")
        ? "Required."
        : null
      : descriptionLength < DESCRIPTION_MIN_TEXT_CHARS
        ? `Description needs at least ${DESCRIPTION_MIN_TEXT_CHARS} characters of text.`
        : null;

  return (
    <FormSection
      id="product-information"
      title="Product information"
      description="What buyers see first — make the title specific, like IndiaMART listings."
    >
      <FieldSet>
        <FieldLegend>Listing</FieldLegend>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="title">Product title <span className="text-destructive">*</span></FieldLabel>
            <Input id="title" name="title" required minLength={10} maxLength={140} aria-invalid={invalidFor("title") || !!titleError} value={v("title")} onChange={(e) => onValueChange("title", e.target.value)} onBlur={() => touch("title")} placeholder="Cotton school socks, ankle length" />
            <FieldDescription>10–140 characters.</FieldDescription>
            {titleError ? <FieldError>{titleError}</FieldError> : errorFor("title")}
          </Field>
          <Field>
            <FieldLabel htmlFor="category_id">Category <span className="text-destructive">*</span></FieldLabel>
            <NativeSelect id="category_id" name="category_id" required aria-invalid={invalidFor("category_id") || !!categoryError} value={v("category_id")} onChange={(e) => onValueChange("category_id", e.target.value)} onBlur={() => touch("category_id")}>
              <NativeSelectOption value="" disabled>Pick a category</NativeSelectOption>
              {categories.map((c) => (
                <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>
              ))}
            </NativeSelect>
            {categoryError ? <FieldError>{categoryError}</FieldError> : errorFor("category_id")}
          </Field>
          <Field>
            <FieldLabel htmlFor="secondary_category_id">Second category (optional)</FieldLabel>
            <NativeSelect id="secondary_category_id" name="secondary_category_id" value={v("secondary_category_id")} onChange={(e) => onValueChange("secondary_category_id", e.target.value)}>
              <NativeSelectOption value="">None</NativeSelectOption>
              {categories
                .filter((c) => c.id !== v("category_id"))
                .map((c) => (
                  <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>
                ))}
            </NativeSelect>
            <FieldDescription>The product also shows in this category.</FieldDescription>
            {errorFor("secondary_category_id")}
          </Field>
        </FieldGroup>
      </FieldSet>
      <FieldSet>
        <FieldLegend>Identification (optional)</FieldLegend>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="seller_sku">Your SKU (optional)</FieldLabel>
            <Input id="seller_sku" name="seller_sku" pattern="[A-Za-z0-9_\-]{3,500}" aria-invalid={invalidFor("seller_sku")} value={v("seller_sku")} onChange={(e) => onValueChange("seller_sku", e.target.value)} placeholder="SCK-ANK-001" />
            <FieldDescription>Leave blank and we&apos;ll generate one. Variants get their own SKUs.</FieldDescription>
            {skuDuplicate === true ? (
              <p className="text-sm text-destructive">This SKU is already used by another product.</p>
            ) : null}
            {skuDuplicate === false && v("seller_sku").trim() !== "" ? (
              <p className="text-sm text-success">SKU is available.</p>
            ) : null}
            {skuError ? <FieldError>{skuError}</FieldError> : errorFor("seller_sku")}
          </Field>
          <FieldGroup className="grid gap-7 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="hsn_code">HSN code (optional)</FieldLabel>
              <Input id="hsn_code" name="hsn_code" pattern="\d{4,8}" inputMode="numeric" aria-invalid={invalidFor("hsn_code")} value={v("hsn_code")} onChange={(e) => onValueChange("hsn_code", e.target.value)} placeholder="6115" />
              <FieldDescription>4–8 digits, as printed on your GST invoice.</FieldDescription>
              {hsnError ? <FieldError>{hsnError}</FieldError> : errorFor("hsn_code")}
            </Field>
            <Field>
              <FieldLabel htmlFor="gst_rate">GST rate (optional)</FieldLabel>
              <NativeSelect id="gst_rate" name="gst_rate" aria-invalid={invalidFor("gst_rate")} value={v("gst_rate")} onChange={(e) => onValueChange("gst_rate", e.target.value)}>
                <NativeSelectOption value="">Not specified</NativeSelectOption>
                {PRODUCT_GST_RATES.map((r) => (
                  <NativeSelectOption key={r} value={String(r)}>{r}%</NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldDescription>Applied on top of the base price.</FieldDescription>
              {gstError ? <FieldError>{gstError}</FieldError> : errorFor("gst_rate")}
            </Field>
          </FieldGroup>
        </FieldGroup>
      </FieldSet>
      <FieldSet>
        <FieldLegend>Pricing</FieldLegend>
        <FieldGroup className="grid gap-7 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="price_per_unit">{marginPct == null ? "Base price (credits)" : "Base price"}</FieldLabel>
            <Input id="price_per_unit" name="price_per_unit" required type="number" min={0.01} step="0.01" inputMode="decimal" aria-invalid={invalidFor("price_per_unit")} value={v("price_per_unit")} onChange={(e) => onValueChange("price_per_unit", e.target.value)} placeholder="50" />
            <FieldDescription>{marginPct == null ? "What buyers pay per unit in Dropship. 1 credit = ₹1. GST is extra." : packageStore ? "Your price for the whole pack, before margin and GST." : "Your price per unit, before margin and GST."}</FieldDescription>
            {priceError ? <FieldError>{priceError}</FieldError> : errorFor("price_per_unit")}
          </Field>
          {marginPct == null ? null : (
          <Field>
            <FieldLabel htmlFor="buy_price">Buy price</FieldLabel>
            {/* Shown only: the shop's margin sets it, so it is not submitted. */}
            <output id="buy_price" htmlFor="price_per_unit" className="flex h-9 items-center rounded-lg border border-brand-100 bg-brand-50 px-3 text-base font-bold text-primary tabular-nums">
              {buyPrice > 0 ? rupees(buyPrice) : "—"}
            </output>
            <FieldDescription>What buyers pay: base price + {marginPct}% margin. GST is extra.</FieldDescription>
          </Field>
          )}
          <Field>
            <FieldLabel htmlFor="mrp">MRP (optional)</FieldLabel>
            <Input id="mrp" name="mrp" type="number" min={0.01} step="0.01" inputMode="decimal" aria-invalid={invalidFor("mrp")} value={v("mrp")} onChange={(e) => onValueChange("mrp", e.target.value)} placeholder="199" />
            <FieldDescription>
              {mrpOff > 0
                ? `Shown crossed out: ${mrpOff}% off.`
                : mrpValue > 0 && buyPrice > 0
                  ? "MRP should be higher than the price buyers pay to show a discount."
                  : "Original price. Shown crossed out with the discount %."}
            </FieldDescription>
            {errorFor("mrp")}
          </Field>
          <Field>
            <FieldLabel htmlFor="unit">Selling unit (optional)</FieldLabel>
            <NativeSelect id="unit" name="unit" aria-invalid={invalidFor("unit")} value={v("unit")} onChange={(e) => onValueChange("unit", e.target.value)}>
              <NativeSelectOption value="">Not specified</NativeSelectOption>
              {PRODUCT_UNITS.map((u) => (
                <NativeSelectOption key={u} value={u}>{u}</NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription>Defaults to pieces when left blank.</FieldDescription>
            {errorFor("unit")}
          </Field>
        </FieldGroup>
      </FieldSet>
      <FieldSet>
        <FieldLegend>Packaging &amp; dispatch</FieldLegend>
        <FieldGroup className="grid gap-7 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="carton_units">Units per carton</FieldLabel>
            <Input id="carton_units" name="carton_units" type="number" min={1} step="1" aria-invalid={invalidFor("carton_units")} value={v("carton_units")} onChange={(e) => onValueChange("carton_units", e.target.value)} placeholder="24" />
            {errorFor("carton_units")}
          </Field>
          <Field>
            <FieldLabel htmlFor="carton_weight_kg">Weight (optional)</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="carton_weight_kg"
                type="number"
                min={0.001}
                step="any"
                inputMode="decimal"
                aria-invalid={invalidFor("carton_weight_kg")}
                value={weightInput}
                onChange={(e) => onValueChange("carton_weight_input", e.target.value)}
                placeholder="12.5"
                className="min-w-0 flex-1"
              />
              <NativeSelect
                aria-label="Weight unit"
                value={weightUnit}
                onChange={(e) => onValueChange("carton_weight_unit", e.target.value)}
                className="w-24"
              >
                {WEIGHT_UNITS.map((u) => (
                  <NativeSelectOption key={u} value={u}>{u}</NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            {/* Always submitted in kg; the server contract is unchanged. */}
            <input type="hidden" name="carton_weight_kg" value={weightKg} />
            {errorFor("carton_weight_kg")}
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="carton_dimensions">Carton dimensions</FieldLabel>
            <Input id="carton_dimensions" name="carton_dimensions" maxLength={100} aria-invalid={invalidFor("carton_dimensions")} value={v("carton_dimensions")} onChange={(e) => onValueChange("carton_dimensions", e.target.value)} placeholder="40 × 30 × 25 cm" />
            <FieldDescription>Optional — length × width × height.</FieldDescription>
            {errorFor("carton_dimensions")}
          </Field>
        </FieldGroup>
      </FieldSet>
      <FieldSet className="col-span-full grid gap-4">
        <Field>
          <FieldLabel htmlFor="description">Description <span className="text-destructive">*</span></FieldLabel>
          <input type="hidden" name="description" value={v("description")} />
          <RichTextEditor
            id="description"
            value={v("description")}
            onChange={(html) => onValueChange("description", html)}
            invalid={invalidFor("description")}
            placeholder="Describe your product — material, sizes, packaging, certifications…"
          />
          <FieldDescription>
            At least {DESCRIPTION_MIN_TEXT_CHARS} characters of text — material, sizes, packaging, certifications.
          </FieldDescription>
          <p className={cn("text-xs tabular-nums", descriptionLength >= DESCRIPTION_MIN_TEXT_CHARS ? "text-success" : "text-muted-foreground")}>
            {descriptionLength} / {DESCRIPTION_MIN_TEXT_CHARS} characters of text
          </p>
          {descError ? <FieldError>{descError}</FieldError> : errorFor("description")}
        </Field>
      </FieldSet>
    </FormSection>
  );
}