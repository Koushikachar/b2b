import type { OpenCart } from "@/lib/supplier/open-carts";

const round = (value: number) => Math.round(value * 100) / 100;
const LISTED = 5;

/** Large enough to order in this shop; a shop without a minimum has nothing to reach. */
export const reachedMinimum = (cart: Pick<OpenCart, "orderable">, minimum: number) => cart.orderable >= minimum;

/** The reminder a team member sends from their own WhatsApp; nothing is sent by itself. */
export function cartReminder(cart: Pick<OpenCart, "name" | "items" | "value">, shop: string, money: (value: number) => string, cartUrl: string): string {
  const first = cart.name && cart.name !== "Name not added" ? ` ${cart.name.split(/\s+/)[0]}` : "";
  const buyable = cart.items.filter((item) => item.inStock);
  const shown = buyable.slice(0, LISTED).map((item) => `• ${item.title} × ${item.quantity}`);
  const more = buyable.length - shown.length;
  return [
    `Hi${first}, this is Direct2Hub.`,
    `You still have ${buyable.length} ${buyable.length === 1 ? "product" : "products"} in your ${shop} cart (${money(round(buyable.reduce((sum, item) => sum + item.total, 0)))}):`,
    ...shown,
    ...(more > 0 ? [`and ${more} more`] : []),
    // Until the move is over: shops/core/closing-notice.tsx.
    ...(shop === "Core" ? ["Core is closing its Surat warehouse soon and moving to Rajkot. If you want these products, please order now."] : []),
    `Open your cart: ${cartUrl}`,
    "Reply here if you need any help.",
  ].join("\n");
}
