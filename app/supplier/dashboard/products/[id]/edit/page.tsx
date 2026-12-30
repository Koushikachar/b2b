import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth/session";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { getSupplierContext } from "@/lib/auth/guard";
import { getCachedActiveCategories } from "@/lib/storefront-cache";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { COMPANY_MARGINS, shopMargin } from "@/lib/pricing";
import { ProductForm, type ExistingProduct } from "../../product-form";

export default async function EditSupplierProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect(LOGIN_PATH);

  const ctx = await getSupplierContext(supabase, user.id);
  if (!ctx) redirect("/supplier/onboarding");
  if (!ctx.verified) redirect("/supplier/dashboard");
  const companyId = ctx.companyId;

  // Categories do not depend on the product row, so start them alongside it.
  const categoriesPromise = getCachedActiveCategories();

  const { data: product } = await supabase
    .from("products")
    .select(
      "id, store_id, title, category_id, seller_sku, hsn_code, gst_rate, carton_units, carton_dimensions, carton_weight_kg, description, unit, negotiable, is_winning, is_hot_selling, secondary_category_id, packaging_details, warranty_return, youtube_url, seo_title, seo_description, seo_image_path, status, is_hidden, updated_at",
    )
    .eq("id", id)
    .eq("supplier_id", companyId)
    .maybeSingle();
  const { store } = await getDashboardStore();
  if (!product || !store || (product.store_id ? product.store_id !== store.id : store.slug !== "d2h-core")) notFound();

  if (store.slug === "dropshopping") {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pt-8">
        <Alert>
          <AlertTitle>Change this product in Select</AlertTitle>
          <AlertDescription>
            “{product.title}” comes from Select. Choose Select at the top and edit it there; Dropship is updated by
            itself. The Dropship price is the base price plus the Dropship margin.
          </AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Button render={<Link href="/supplier/dashboard/products/margin" />} nativeButton={false}>
            Dropship margin
          </Button>
          <Button render={<Link href="/supplier/dashboard/products" />} nativeButton={false} variant="outline">
            Back to products
          </Button>
        </div>
      </div>
    );
  }

  if (product.status === "pending") {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pt-8">
        <Alert>
          <AlertTitle>Under review</AlertTitle>
          <AlertDescription>
            “{product.title}” is being reviewed and cannot be edited right now.
            If anything needs fixing, it will come back with a note.
          </AlertDescription>
        </Alert>
        <div>
          <Button render={<Link href="/supplier/dashboard/products" />} variant="outline">
            Back to products
          </Button>
        </div>
      </div>
    );
  }

  // Images, variants, base prices and categories are independent reads.
  const [{ data: images }, { data: variants }, { data: basePrices, error: basePricesError }, categories, mrpResult, { data: company, error: marginError }] =
    await Promise.all([
      supabase.from("product_images").select("id, path").eq("product_id", id).order("sort"),
      supabase
        .from("product_variants")
        .select("id, label, attrs, seller_sku, moq, stock_qty")
        .eq("product_id", id)
        .order("sort"),
      // Base prices are private, so they come from the supplier_prices view
      // rather than the products table.
      supabase
        .from("supplier_prices")
        .select("product_id, price_per_unit, sample_price, variants")
        .eq("product_id", id)
        .maybeSingle(),
      categoriesPromise,
      // Separate read: tolerates a database without the `mrp` column yet.
      supabase.from("products").select("mrp").eq("id", id).maybeSingle(),
      supabase.from("companies").select(COMPANY_MARGINS).eq("id", companyId).maybeSingle(),
    ]);
  const mrp = mrpResult.error ? null : (mrpResult.data?.mrp as number | null) ?? null;

  // Never fall through to a zero base price here: the form would prefill 0 and
  // the supplier's real price would look like a mistake.
  if (marginError) throw marginError;
  if (basePricesError) {
    console.error(
      "supplier_prices lookup failed:",
      basePricesError.code,
      basePricesError.message,
    );
    throw basePricesError;
  }

  const baseVariantPrices = new Map<string, number>(
    (basePrices?.variants ?? []).map((v: { id: string; price: number }) => [
      v.id,
      Number(v.price),
    ]),
  );

  const existing: ExistingProduct = {
    id: product.id,
    title: product.title,
    category_id: product.category_id,
    seller_sku: product.seller_sku,
    hsn_code: product.hsn_code,
    gst_rate: product.gst_rate != null ? Number(product.gst_rate) : null,
    carton_units: product.carton_units,
    carton_dimensions: product.carton_dimensions,
    carton_weight_kg:
      product.carton_weight_kg != null ? Number(product.carton_weight_kg) : null,
    description: product.description,
    unit: product.unit,
    price_per_unit: Number(basePrices?.price_per_unit ?? 0),
    mrp: mrp != null ? Number(mrp) : null,
    negotiable: product.negotiable,
    is_winning: product.is_winning ?? false,
    is_hot_selling: product.is_hot_selling ?? false,
    secondary_category_id: product.secondary_category_id ?? null,
    packaging_details: product.packaging_details,
    warranty_return: product.warranty_return,
    youtube_url: product.youtube_url,
    seo_title: product.seo_title,
    seo_description: product.seo_description,
    seo_image_path: product.seo_image_path,
    status: product.status,
    images: images ?? [],
    variants: (variants ?? []).map((v) => {
      const attrs = (v.attrs ?? {}) as Record<string, string>;
      const entries = Object.entries(attrs);
      return {
        id: v.id,
        label: v.label,
        attr_key: entries[0]?.[0] ?? "",
        attr_value: entries[0]?.[1] ?? "",
        attrs,
        seller_sku: v.seller_sku,
        price: baseVariantPrices.get(v.id) ?? 0,
        moq: v.moq,
        stock_qty: v.stock_qty,
      };
    }),
  };

  return (
    <ProductForm
      packageStore={store?.slug === "ecom-package"}
      marginPct={shopMargin(company, store)}
      storeId={store.id}
      // Remount from the saved data after each save (the form stays open).
      key={id + ":" + String(product.updated_at ?? "")}
      mode="edit"
      product={existing}
      categories={categories.map(({ id, name }) => ({ id, name }))}
      title="Edit product"
      description={
        product.status === "approved"
          ? product.is_hidden
            ? "This listing is hidden from the storefront. Changes save instantly and it stays hidden."
            : "Changes go live immediately."
          : "Edits save instantly. Submit for review when you are ready to publish."
      }
    />
  );
}
