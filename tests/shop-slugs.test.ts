import { D2H_CORE, D2H_SELECT } from "../lib/stores";
import { describe, expect, it } from "vitest";
import { isShopSlug, shopForPath } from "../lib/shop-slugs";

describe("shopForPath", () => {
  it("selects the matching catalogue when visiting a store profile", () => {
    expect(shopForPath(D2H_SELECT.href)).toBe("d2h-select");
    expect(shopForPath(D2H_CORE.href)).toBe("d2h-core");
    expect(shopForPath("/stores")).toBeNull();
  });

  it("puts the home page in D2H Core", () => {
    expect(shopForPath("/")).toBe("d2h-core");
  });

  it("puts /select and its pages in D2H Select", () => {
    expect(shopForPath("/select")).toBe("d2h-select");
    expect(shopForPath("/select/winning")).toBe("d2h-select");
    expect(shopForPath("/select/under/99")).toBe("d2h-select");
  });

  it("leaves shared pages and look-alike paths alone", () => {
    expect(shopForPath("/products")).toBeNull();
    expect(shopForPath("/cart")).toBeNull();
    expect(shopForPath("/selection")).toBeNull();
  });
});

describe("isShopSlug", () => {
  it("accepts only the two shops", () => {
    expect(isShopSlug("d2h-core")).toBe(true);
    expect(isShopSlug("d2h-select")).toBe(true);
    expect(isShopSlug("d2h-other")).toBe(false);
    expect(isShopSlug(undefined)).toBe(false);
  });
});

it("uses Select's own profile and fulfilment details", () => {
  expect(D2H_SELECT.href).toBe("/stores/d2h-select");
  expect(D2H_SELECT.warehouse).toBe("Rajkot, Gujarat");
  expect(D2H_SELECT.minOrderValue).toBe(6000);
  expect(JSON.stringify(D2H_SELECT)).not.toMatch(/Core|Surat/);
  expect(D2H_CORE.warehouse).toBe("Surat, Gujarat");
});
