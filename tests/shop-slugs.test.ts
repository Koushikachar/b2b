import { D2H_CORE, D2H_SELECT } from "@/shops/shared/profiles";
import { describe, expect, it } from "vitest";
import { isShopSlug, productPath, shopForOrder, shopForPath, withoutShop } from "@/shops/shared/slugs";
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

  it("puts /dropship and its pages in Dropship", () => {
    expect(shopForPath("/dropship/under/99")).toBe("dropshopping");
    expect(shopForPath("/stores/dropshopping")).toBe("dropshopping");
    expect(shopForPath("/dropshipping")).toBeNull();
  });

  it("leaves shared pages and look-alike paths alone", () => {
    expect(shopForPath("/products")).toBeNull();
    expect(shopForPath("/cart")).toBeNull();
    expect(shopForPath("/selection")).toBeNull();
  });
});

describe("product addresses", () => {
  it("puts a product under its shop", () => {
    expect(productPath("d2h-select", "1")).toBe("/select/products/1");
    expect(productPath("dropshopping", "1")).toBe("/dropship/products/1");
    // Products from before the shops have none: Core.
    expect(productPath(null, "1")).toBe("/core/products/1");
    expect(shopForPath("/package/products/1")).toBe("ecom-package");
  });

  it("reads the page without its shop", () => {
    expect(withoutShop("/select/products/1")).toBe("/products/1");
    expect(withoutShop("/core/products")).toBe("/products");
    expect(withoutShop("/select/winning")).toBe("/select/winning");
    expect(withoutShop("/cart")).toBe("/cart");
  });
});

describe("shopForOrder", () => {
  it("reads the shop from the order number", () => {
    expect(shopForOrder("DPACKAGE-100001")).toBe("ecom-package");
    expect(shopForOrder("DSELECT-100002")).toBe("d2h-select");
    expect(shopForOrder("DDROPSHIP-100001")).toBe("dropshopping");
    expect(shopForOrder("DCORE-100195")).toBe("d2h-core");
    expect(shopForOrder("D2H-000042")).toBe("d2h-core");
  });
});

describe("isShopSlug", () => {
  it("accepts only configured shops", () => {
    expect(isShopSlug("d2h-core")).toBe(true);
    expect(shopForPath("/package")).toBe("ecom-package");
    expect(shopForPath("/package/find-my-size")).toBe("ecom-package");
    expect(shopForPath("/packages")).toBeNull();
    expect(isShopSlug("ecom-package")).toBe(true);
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
