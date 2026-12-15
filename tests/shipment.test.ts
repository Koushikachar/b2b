import { describe, expect, it } from "vitest";
import { COURIERS, shipmentSchema, trackingUrl } from "../lib/orders/shipment";

const orderId = "11111111-1111-4111-8111-111111111111";

describe("trackingUrl", () => {
  const base = "https://vyomatracker.vercel.app/track/";

  it("opens the courier the seller picked", () => {
    for (const { code, name } of COURIERS) {
      expect(trackingUrl("AWB123", `Vyoma Route - ${name}`)).toBe(`${base}AWB123?carrier=${code}`);
    }
  });

  it("understands couriers typed by hand on older orders", () => {
    expect(trackingUrl("324440300", "Vyoma Route - delhivery")).toBe(`${base}324440300?carrier=delhivery`);
    expect(trackingUrl("LUAP0001", "Vyoma Route -ekart")).toBe(`${base}LUAP0001?carrier=ekart`);
  });

  it("lets the tracker detect the courier when none is named", () => {
    expect(trackingUrl("324440300", "Vyoma Route")).toBe(`${base}324440300`);
    expect(trackingUrl("324440300", null)).toBe(`${base}324440300`);
  });

  it("trims and encodes the tracking number", () => {
    expect(trackingUrl(" AB/12?x=1 ", null)).toBe(`${base}AB%2F12%3Fx%3D1`);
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
