import { z } from "zod";

/**
 * Couriers a seller can pick when shipping; `code` is the Vyoma tracker's own
 * name for it. To offer another one, add it here (the tracker also knows
 * dhl, fedex and ups).
 */
export const COURIERS = [
  { code: "ekart", name: "Ekart" },
  { code: "delhivery", name: "Delhivery" },
  { code: "xpressbees", name: "Xpressbees" },
] as const;

/**
 * Public tracking page for a tracking number (it can't be shown inside our
 * pages: the tracker forbids framing, so it opens in a new tab). With no known
 * courier in `carrier` the tracker detects it from the number; naming the
 * wrong one makes it answer "couldn't track that shipment".
 */
export function trackingUrl(trackingRef: string, carrier: string | null): string {
  const named = carrier?.toLowerCase() ?? "";
  const courier = COURIERS.find(({ code }) => named.includes(code));
  return `https://vyomatracker.vercel.app/track/${encodeURIComponent(trackingRef.trim())}${courier ? `?carrier=${courier.code}` : ""}`;
}

/**
 * Shipment details a supplier records when marking an order shipped. Carrier
 * and tracking number are required so the buyer can always track the parcel.
 * Kept out of the "use server" actions file so it can be unit-tested.
 */
export const shipmentSchema = z.object({
  orderId: z.string().uuid("Invalid order."),
  carrier: z
    .string({ error: "Enter the carrier." })
    .trim()
    .min(1, "Enter the carrier.")
    .max(120, "Keep the carrier name under 120 characters."),
  trackingRef: z
    .string({ error: "Enter the tracking number." })
    .trim()
    .min(1, "Enter the tracking number.")
    .max(80, "Keep the tracking number under 80 characters."),
  shipmentNotes: z.string().trim().max(500, "Keep the notes under 500 characters.").optional(),
});
