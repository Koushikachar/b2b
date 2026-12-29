import { describe, expect, it } from "vitest";
import { COMPANY } from "../lib/company";
import { FAQS, DEFAULT_OG_IMAGE, llmsTxt, siteJsonLd } from "../lib/seo";
import { categorySeoDescription, categorySeoTitle } from "../lib/category-seo";
import { SHOWCASES } from "../lib/showcase";

// Owner, 2026-12-09: Direct2Hub is an all-in-one ecommerce enablement
// platform, not a "wholesale marketplace". Owner, 2026-12-29: be found for
// wholesale searches, so products and prices may be called wholesale.
const SITE = "https://direct2hub.in";

describe("brand positioning in search and AI text", () => {
  it("names Direct2Hub an all-in-one ecommerce enablement platform", () => {
    expect(COMPANY.tagline).toBe("All-in-One Ecommerce Enablement Platform");
    expect(llmsTxt(SITE, [])).toMatch(/all-in-one ecommerce enablement platform/i);
    expect(JSON.stringify(siteJsonLd(SITE))).toMatch(/all-in-one ecommerce enablement platform/i);
    expect(FAQS[0].answer).toMatch(/all-in-one ecommerce enablement platform/i);
  });

  it("never calls the site a wholesale marketplace", () => {
    const text = [
      llmsTxt(SITE, [{ name: "Kitchen & Dining", slug: "kitchen-dining" }]),
      JSON.stringify(siteJsonLd(SITE)),
      JSON.stringify(FAQS),
      DEFAULT_OG_IMAGE.alt,
      categorySeoTitle("kitchen-dining", "Kitchen & Dining"),
      categorySeoTitle("new-category", "New Category"),
      categorySeoDescription("Kitchen & Dining"),
      JSON.stringify(SHOWCASES),
    ].join("\n");
    expect(text).not.toMatch(/wholesale (marketplace|platform)/i);
  });
});
