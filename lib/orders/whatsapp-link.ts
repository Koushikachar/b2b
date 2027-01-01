import { SHOPS, isShopSlug } from "@/shops/shared/slugs";
import { WHATSAPP_NUMBER } from "@/lib/site";

// Buyer -> Direct2Hub WhatsApp contact link.
//
// This is a plain wa.me deep link that opens the buyer's own WhatsApp with a
// pre-filled message — nothing is sent automatically, no credentials are
// involved, and the message carries only the order reference and the
// supplier's business name. Delivery addresses, phone numbers and prices are
// never placed into the link text.

/**
 * Build a wa.me deep link for an Indian mobile number, or null when the
 * stored number cannot be turned into a valid +91 mobile (any caller should
 * then fall back to a plain "contact the supplier" message instead).
 *
 * Accepts 10-digit national numbers and common +91 / 0-prefixed forms, since
 * `companies.phone` is free text entered during KYB.
 */
export function whatsappContactLink(
  phone: string | null | undefined,
  message: string,
): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  let national = digits;
  if (digits.length === 10) {
    national = digits;
  } else if (digits.length === 12 && digits.startsWith("91")) {
    national = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    national = digits.slice(1);
  } else if (digits.length === 13 && digits.startsWith("910")) {
    national = digits.slice(3);
  } else {
    return null;
  }
  // Indian mobiles start 6-9 (same rule as buyer_addresses in the schema).
  if (!/^[6-9]\d{9}$/.test(national)) return null;
  return `https://wa.me/91${national}?text=${encodeURIComponent(message)}`;
}

/**
 * Every question goes to one number; the message says which shop and product it is
 * about. The order number is included only once the buyer has placed that order.
 */
export function d2hWhatsappLink({
  orderReference,
  productTitle,
  storeSlug,
  cart = [],
}: {
  orderReference?: string;
  productTitle?: string;
  storeSlug?: string | null;
  /** A question from the cart: names its first products, never their prices. */
  cart?: { title: string; quantity: number }[];
}): string {
  const shop = isShopSlug(storeSlug) ? storeSlug : null;
  const message = orderReference
    ? `Hi Direct2Hub, I completed order ${orderReference}.`
    : cart.length > 0
      ? [
          `Hi Direct2Hub${shop ? ` ${SHOPS[shop].label}` : ""}, I have a question about my cart:`,
          ...cart.slice(0, 5).map((line) => `• ${line.title} × ${line.quantity}`),
          ...(cart.length > 5 ? [`and ${cart.length - 5} more`] : []),
        ].join("\n")
    : productTitle
      ? `Hi Direct2Hub ${SHOPS[shop ?? "d2h-core"].label}, I'm interested in ${productTitle}.`
      : shop === "ecom-package"
        ? "Hi Direct2Hub Package, I need help with packaging: boxes, courier bags, tape or labels."
        : shop
          ? `Hi Direct2Hub ${SHOPS[shop].label}, I want to know more about your products.`
          : "Hi Direct2Hub, I have a question.";
  // The number is a fixed, valid mobile, so this never returns null.
  return whatsappContactLink(WHATSAPP_NUMBER, message) ?? `https://wa.me/91${WHATSAPP_NUMBER}`;
}
