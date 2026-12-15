import { trackingUrl } from "@/lib/orders/shipment";

/** Opens the carrier's tracking page in a new tab (it can't load inside ours). */
export function TrackParcelLink({ trackingRef, carrier }: { trackingRef: string; carrier: string | null }) {
  return (
    <a
      href={trackingUrl(trackingRef, carrier)}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold text-primary underline-offset-2 hover:underline"
    >
      Track parcel
    </a>
  );
}
