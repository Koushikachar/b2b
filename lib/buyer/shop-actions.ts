"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { getAuthUser } from "@/lib/auth/session";
import { EPHEMERAL_SESSION_PREFIX } from "@/lib/storefront/session-cookie";
import { getStorefrontSessionId } from "@/lib/storefront/events";
import { STORE_COOKIE_NAME } from "@/lib/store-context-types";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { canSeeShopSlug, getShopStoreBySlug } from "@/shops/shared/current-shop";
import { OTHER_INTEREST, getInterestOptions, interestCookie } from "@/shops/shared/interests";
import { SHOP_COOKIE_OPTIONS, SHOP_SLUGS } from "@/shops/shared/slugs";

const shopSchema = z.enum(SHOP_SLUGS as [string, ...string[]]).transform((slug) => slug as (typeof SHOP_SLUGS)[number]);

/**
 * Someone opened a product of another shop (from Google, a link or a saved
 * page): make that shop the one they are in, so search, cart and suggestions
 * all belong to it.
 */
export async function enterShop(slug: string): Promise<boolean> {
  const shop = shopSchema.safeParse(slug);
  if (!shop.success || !(await canSeeShopSlug(shop.data))) return false;
  (await cookies()).set(STORE_COOKIE_NAME, shop.data, SHOP_COOKIE_OPTIONS);
  return true;
}

const interestSchema = z.object({
  shop: shopSchema,
  choices: z.array(z.string().trim().min(1).max(60)).min(1).max(10),
  other: z.string().trim().max(80).optional(),
});

export type InterestResult = { ok: boolean; message: string };

/** Saves the answer to "Which products do you sell most?" for one shop. */
export async function saveShopInterest(input: z.input<typeof interestSchema>): Promise<InterestResult> {
  const parsed = interestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose an answer first." };
  const { shop, other } = parsed.data;
  const choices = [...new Set(parsed.data.choices)];
  if (!(await canSeeShopSlug(shop))) return { ok: false, message: "This shop is not open yet." };
  const options = await getInterestOptions(shop);
  if (!choices.every((choice) => choice === OTHER_INTEREST || options.some((option) => option.value === choice))) {
    return { ok: false, message: "Choose answers from the list." };
  }

  // The cookie personalises the shop even if saving for the dashboard fails.
  (await cookies()).set(interestCookie(shop), choices.join(","), { ...SHOP_COOKIE_OPTIONS, maxAge: 60 * 60 * 24 * 365 });

  const visitorId = await getStorefrontSessionId();
  // No visitor cookie means a crawler or a blocked browser: nothing to count.
  if (!visitorId.startsWith(EPHEMERAL_SESSION_PREFIX)) {
    const [user, store] = await Promise.all([getAuthUser(await createClient()), getShopStoreBySlug(shop)]);
    const { error } = await createAdminClient()
      .from("shop_interests")
      .upsert(
        choices.map((choice) => ({
          visitor_id: visitorId.slice(0, 80),
          store_id: store.id,
          choice,
          other_text: choice === OTHER_INTEREST ? other || null : null,
          buyer_id: user?.id ?? null,
        })),
      );
    if (error) console.error("saveShopInterest failed:", error.code);
  }
  return { ok: true, message: "" };
}
