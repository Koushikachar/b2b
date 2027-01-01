import { describe, expect, it } from "vitest";
import { d2hWhatsappLink, whatsappContactLink } from "@/lib/orders/whatsapp-link";

// WhatsApp links are plain deep links: no credentials, no automatic sending,
// and the message carries no address, phone or price. The builder must reject
// anything that isn't a plausible Indian mobile rather than emit a broken link.

describe("whatsappContactLink", () => {
  it("builds a wa.me link from a 10-digit national number", () => {
    expect(whatsappContactLink("9876543210", "Hello")).toBe(
      "https://wa.me/919876543210?text=Hello",
    );
  });

  it("accepts common +91 / 0 prefixed forms", () => {
    expect(whatsappContactLink("+91 98765-43210", "Hi")).toBe(
      "https://wa.me/919876543210?text=Hi",
    );
    expect(whatsappContactLink("09876543210", "Hi")).toBe(
      "https://wa.me/919876543210?text=Hi",
    );
  });

  it("URL-encodes the message", () => {
    expect(whatsappContactLink("9876543210", "Order D2H-100001 ready?")).toBe(
      "https://wa.me/919876543210?text=Order%20D2H-100001%20ready%3F",
    );
  });

  it("rejects missing, malformed and non-Indian numbers", () => {
    expect(whatsappContactLink(null, "Hi")).toBeNull();
    expect(whatsappContactLink("", "Hi")).toBeNull();
    expect(whatsappContactLink("12345", "Hi")).toBeNull();
    expect(whatsappContactLink("551234567890", "Hi")).toBeNull();
    // Leading digit outside the Indian mobile range.
    expect(whatsappContactLink("5876543210", "Hi")).toBeNull();
  });
});

const text = (href: string) => new URL(href).searchParams.get("text");

describe("d2hWhatsappLink", () => {
  it("names the first five products of a cart, without prices", () => {
    const cart = Array.from({ length: 7 }, (_, i) => ({ title: `Box ${i + 1}`, quantity: 2, lineTotal: 999 }));
    const message = new URL(d2hWhatsappLink({ storeSlug: "d2h-select", cart })).searchParams.get("text");
    expect(message).toBe("Hi Direct2Hub Select, I have a question about my cart:\n• Box 1 × 2\n• Box 2 × 2\n• Box 3 × 2\n• Box 4 × 2\n• Box 5 × 2\nand 2 more");
  });

  it("support questions go to support, product pages to Direct2Hub Core", () => {
    expect(d2hWhatsappLink({}).startsWith("https://wa.me/919187166233?")).toBe(true);
    expect(d2hWhatsappLink({ productTitle: "Car Seat Belt Cover" }).startsWith("https://wa.me/919187166233?")).toBe(true);
  });

  it("routes Select product questions to the Select team", () => {
    const href = d2hWhatsappLink({ productTitle: "Soap box", storeSlug: "d2h-select" });
    expect(new URL(href).pathname).toBe("/919187166233");
    expect(text(href)).toBe("Hi Direct2Hub Select, I'm interested in Soap box.");
    const core = d2hWhatsappLink({ productTitle: "Soap box", storeSlug: "d2h-core" });
    expect(new URL(core).pathname).toBe("/919187166233");
    expect(text(core)).toContain("Direct2Hub Core");
  });

  it("anything about an order goes to the orders number", () => {
    expect(d2hWhatsappLink({ orderReference: "D2H-100118" }).startsWith("https://wa.me/919187166233?")).toBe(true);
  });

  it("names the order once the buyer has placed it", () => {
    expect(text(d2hWhatsappLink({ orderReference: "D2H-100118" }))).toBe(
      "Hi Direct2Hub, I completed order D2H-100118.",
    );
  });

  it("asks about the product, without any order number, before an order", () => {
    expect(text(d2hWhatsappLink({ productTitle: "Car Seat Belt Cover" }))).toBe(
      "Hi Direct2Hub Core, I'm interested in Car Seat Belt Cover.",
    );
  });

  it("falls back to a general question", () => {
    expect(text(d2hWhatsappLink({}))).toBe("Hi Direct2Hub, I have a question.");
  });
});
