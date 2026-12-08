import { describe, expect, it } from "vitest";
import { shipmentSchema, trackingUrl } from "../lib/orders/shipment";

const orderId = "11111111-1111-4111-8111-111111111111";

describe("trackingUrl", () => {
  it("links the tracking number to the tracker, safely encoded", () => {
    expect(trackingUrl(" 1234567890 ")).toBe("https://vyomatracker.vercel.app/track/1234567890?carrier=ekart");
    expect(trackingUrl("AB/12?x=1")).toBe("https://vyomatracker.vercel.app/track/AB%2F12%3Fx%3D1?carrier=ekart");
  });
});

describe("shipmentSchema", () => {
  it("accepts a carrier and tracking number so the buyer can track the parcel", () => {
    const parsed = shipmentSchema.safeParse({ orderId, carrier: " Delhivery ", trackingRef: "AWB123" });
    expect(parsed.success && parsed.data).toEqual({ orderId, carrier: "Delhivery", trackingRef: "AWB123" });
  });

  it("requires the tracking number", () => {
    const parsed = shipmentSchema.safeParse({ orderId, carrier: "Delhivery", trackingRef: "  " });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].message).toBe("Enter the tracking number.");
  });

  it("requires the carrier", () => {
    const parsed = shipmentSchema.safeParse({ orderId, trackingRef: "AWB123" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].message).toBe("Enter the carrier.");
  });
});
