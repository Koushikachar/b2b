import { D2H_CORE, D2H_SELECT } from "../lib/stores";
import { describe, expect, it } from "vitest";
import { isShopSlug, shopForPath } from "../lib/shop-slugs";
import nextConfig from "../next.config";

describe("shopForPath", () => {
  it("selects the matching catalogue when visiting a store profile", () => {
    expect(shopForPath(D2H_SELECT.href)).toBe("d2h-select");
    expect(shopForPath(D2H_CORE.href)).toBe("d2h-core");
    expect(shopForPath("/stores")).toBeNull();
  });

  it("gives D2H Core its own home, apart from the site's first page", () => {
    expect(shopForPath("/core")).toBe("d2h-core");
    expect(shopForPath("/")).toBeNull();
  });

  it("opens the site on D2H Select, after the other hosts are sent to the main one", async () => {
    const redirects = await nextConfig.redirects!();
    const root = redirects.filter((r) => r.source === "/");
    expect(root.at(-1)).toEqual({ source: "/", destination: "/select", permanent: false });
    expect(root.slice(0, -1).every((r) => r.has?.[0].type === "host")).toBe(true);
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
  expect(D2H_SELECT.minOrderValue).toBe(4000);
  expect(JSON.stringify(D2H_SELECT)).not.toMatch(/Core|Surat/);
  expect(D2H_CORE.warehouse).toBe("Surat, Gujarat");
});
