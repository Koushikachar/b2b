"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, getSupplierContext, requireOwnerCompany } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteConfirmationError } from "@/lib/supplier/delete-account";
import {
  businessProfileSchema,
  kybSchema,
  marginPctSchema,
  validateLogoFile,
} from "@/lib/supplier/kyb";

export type KybActionState = {
  ok: boolean;
  message: string;
};

export async function submitKyb(
  _prevState: KybActionState,
  formData: FormData,
): Promise<KybActionState | never> {
  const { supabase, user } = await requireUser();

  // Verification is owner-only: staff manage the catalogue, never the company
  // profile. (submit_kyb stays owner-only at the database level too.)
  const ctx = await getSupplierContext(supabase, user.id);
  if (ctx?.role === "staff") {
    return {
      ok: false,
      message: "Only the business owner can manage the business profile.",
    };
  }

  const parsed = kybSchema.safeParse({
    business_name: formData.get("business_name"),
    contact_person: formData.get("contact_person"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    city: formData.get("city"),
    state: formData.get("state"),
    pincode: formData.get("pincode"),
    gstin: formData.get("gstin"),
    pan: formData.get("pan"),
  });

  if (!parsed.success) {
    console.error("submitKyb validation failed:", parsed.error.issues);
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Check the form and try again.",
    };
  }

  // Logo is optional: upload when provided, otherwise keep any stored one.
  const { data: preExisting } = await supabase
    .from("companies")
    .select("id, logo_path")
    .eq("owner_id", user.id)
    .maybeSingle();

  let logoPath = preExisting?.logo_path ?? null;
  const logoValue = formData.get("logo");
  const logoFile =
    logoValue instanceof File && logoValue.size > 0 ? logoValue : null;
  if (logoFile) {
    const logoError = await validateLogoFile(logoFile);
    if (logoError) {
      return { ok: false, message: `Logo: ${logoError}` };
    }
    try {
      const safeName = logoFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user.id}/logo_${Date.now()}_${safeName}`;
      const { error: logoUploadError } = await supabase.storage
        .from("company_logos")
        .upload(path, logoFile, {
          contentType: logoFile.type,
          upsert: false,
        });
      if (logoUploadError) {
        throw logoUploadError;
      }
      logoPath = path;
    } catch (err) {
      console.error("submitKyb logo upload failed:", err);
      return { ok: false, message: "Could not upload the logo. Try again." };
    }
  }

  const { data: existing } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", user.id)
    .maybeSingle();

  const payload = {
    business_name: parsed.data.business_name,
    contact_person: parsed.data.contact_person,
    phone: parsed.data.phone,
    address: parsed.data.address,
    city: parsed.data.city,
    state: parsed.data.state,
    pincode: parsed.data.pincode,
    gstin: parsed.data.gstin,
    pan: parsed.data.pan,
    bank_account: parsed.data.bank_account,
    bank_ifsc: parsed.data.bank_ifsc,
    logo_path: logoPath,
  };

  if (existing) {
    const { error: updateError } = await supabase
      .from("companies")
      .update(payload)
      .eq("owner_id", user.id);

    if (updateError) {
      console.error("submitKyb companies update failed:", updateError);
      return { ok: false, message: "Could not save. Try again." };
    }

    const { error: submitError } = await supabase.rpc("submit_kyb", {
      p_company_id: existing.id,
    });
    if (submitError) {
      console.error("submitKyb rpc failed:", submitError);
      return { ok: false, message: "Could not activate. Try again." };
    }
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from("companies")
      .insert({
        owner_id: user.id,
        ...payload,
        kyb_status: "draft",
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      console.error("submitKyb companies insert failed:", insertError);
      return { ok: false, message: "Could not save. Try again." };
    }

    const { error: submitError } = await supabase.rpc("submit_kyb", {
      p_company_id: inserted.id,
    });
    if (submitError) {
      console.error("submitKyb rpc failed:", submitError);
      return { ok: false, message: "Could not activate. Try again." };
    }
  }

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ user_type: "supplier" })
    .eq("id", user.id);

  if (profileError) {
    console.error("submitKyb profile update failed:", profileError);
    return { ok: false, message: "Could not save. Try again." };
  }

  redirect("/supplier/dashboard");
}

/**
 * Edit-anytime business profile: logo, company name, contact name, phone,
 * address and GSTIN (printed on invoices). Column whitelist — kyb_status,
 * documents and bank fields are untouched, so edits never trigger
 * re-verification.
 */
export async function updateBusinessProfile(
  _prevState: KybActionState,
  formData: FormData,
): Promise<KybActionState> {
  const { supabase, user } = await requireUser();

  const parsed = businessProfileSchema.safeParse({
    business_name: formData.get("business_name"),
    contact_person: formData.get("contact_person"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    city: formData.get("city"),
    state: formData.get("state"),
    pincode: formData.get("pincode"),
    gstin: formData.get("gstin") ?? "",
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Check the form and try again.",
    };
  }

  const companyId = await requireOwnerCompany(supabase, user.id);

  const { data: existing } = await supabase
    .from("companies")
    .select("id, logo_path")
    .eq("id", companyId)
    .maybeSingle();
  if (!existing) {
    redirect("/supplier/onboarding");
  }

  let logoPath = existing.logo_path;
  const logoValue = formData.get("logo");
  const logoFile =
    logoValue instanceof File && logoValue.size > 0 ? logoValue : null;
  if (logoFile) {
    const logoError = await validateLogoFile(logoFile);
    if (logoError) {
      return { ok: false, message: `Logo: ${logoError}` };
    }
    const safeName = logoFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${user.id}/logo_${Date.now()}_${safeName}`;
    const { error: uploadError } = await supabase.storage
      .from("company_logos")
      .upload(path, logoFile, {
        contentType: logoFile.type,
        upsert: false,
      });
    if (uploadError) {
      console.error("updateBusinessProfile logo upload failed:", uploadError);
      return { ok: false, message: "Could not upload the logo. Try again." };
    }
    logoPath = path;
  }

  const { error } = await supabase
    .from("companies")
    .update({
      business_name: parsed.data.business_name,
      contact_person: parsed.data.contact_person,
      phone: parsed.data.phone,
      address: parsed.data.address,
      city: parsed.data.city,
      state: parsed.data.state,
      pincode: parsed.data.pincode,
      gstin: parsed.data.gstin,
      logo_path: logoPath,
    })
    .eq("id", companyId);
  if (error) {
    console.error("updateBusinessProfile failed:", error);
    return { ok: false, message: "Could not save. Try again." };
  }

  if (logoFile && existing.logo_path) {
    await supabase.storage.from("company_logos").remove([existing.logo_path]);
  }

  revalidatePath("/supplier/dashboard");
  revalidatePath("/supplier/dashboard/business");
  return { ok: true, message: "Saved." };
}

/**
 * Supplier-set margin of one shop, edited from Products → Margin. The form
 * names the shop it was opened for, so switching shops in another tab can never
 * change the wrong one. Only the margin is written; no re-verification.
 */
export async function updateMargin(
  _prevState: KybActionState,
  formData: FormData,
): Promise<KybActionState> {
  const { supabase, user } = await requireUser();

  const parsed = marginPctSchema.safeParse(formData.get("margin_pct"));
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Check the form and try again.",
    };
  }

  const storeId = z.uuid().safeParse(formData.get("store_id"));
  if (!storeId.success) return { ok: false, message: "Choose a shop first, then try again." };

  const { data, error } = await supabase
    .from("company_store_margins")
    .update({ margin_pct: parsed.data, updated_at: new Date().toISOString() })
    .eq("company_id", await requireOwnerCompany(supabase, user.id))
    .eq("store_id", storeId.data)
    .select("store_id")
    .maybeSingle();
  if (error) {
    console.error("updateMargin failed:", error);
    return { ok: false, message: "Could not save. Try again." };
  }
  if (!data) return { ok: false, message: "Add a product in this shop first, then set its margin." };
  // Prices on the storefront are cached; show the new margin right away.
  updateTag("prices");
  updateTag("products");

  revalidatePath("/supplier/dashboard");
  revalidatePath("/supplier/dashboard/products");
  revalidatePath("/supplier/dashboard/products/margin");
  return { ok: true, message: "Saved." };
}

export type AccountActionState = {
  ok: boolean;
  message: string;
};

/**
 * Delete the authenticated supplier's account.
 *
 * Only the company owner can do this: staff removing themselves from a team is
 * a separate flow, while this deletes the whole business account. Deleting the
 * auth user cascades through the database: profiles -> company -> products ->
 * images/variants, and company_members, so the supplier's entire footprint is
 * removed. The session is cleared so the client can navigate back to log in.
 */
/**
 * Permanently deletes the owner's account; the database cascade removes the
 * company and every product, image, coupon and customer with it. Requires the
 * exact company name, checked here on the server, so a stray click can never
 * wipe a catalogue.
 */
export async function deleteAccount(
  confirmName: string,
  confirmPhrase: string,
): Promise<AccountActionState> {
  const { supabase, user } = await requireUser();

  const ctx = await getSupplierContext(supabase, user.id);
  if (!ctx || ctx.role !== "owner") {
    return {
      ok: false,
      message: "Only the business owner can delete the supplier account.",
    };
  }

  const { data: company } = await supabase
    .from("companies")
    .select("business_name")
    .eq("id", ctx.companyId)
    .maybeSingle();
  const confirmError = deleteConfirmationError(
    company?.business_name ?? "",
    confirmName,
    confirmPhrase,
  );
  if (confirmError) return { ok: false, message: confirmError };

  // Service role is required: auth.admin.deleteUser is not exposed to the
  // caller's regular (RLS-bound) token.
  try {
    const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
    if (error) {
      console.error("deleteAccount failed:", error);
      return { ok: false, message: "Could not delete account. Try again." };
    }
  } catch (err) {
    // e.g. SUPABASE_SERVICE_ROLE_KEY missing on the server: a message, not a 500.
    console.error("deleteAccount failed:", err);
    return { ok: false, message: "Could not delete account right now. Please contact support." };
  }

  // Clear the session now that the auth user no longer exists.
  await supabase.auth.signOut();
  return { ok: true, message: "Your supplier account has been deleted." };
}