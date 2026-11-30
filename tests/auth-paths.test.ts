import { describe, expect, it } from "vitest";
import { getPostLoginPath, getSafeNextPath, isSignedInOnlyPath, isSignedOutOnlyPath } from "../lib/auth/paths";

describe("getPostLoginPath (never land on a login page once signed in)", () => {
  it("keeps a real destination", () => {
    expect(getPostLoginPath("/cart")).toBe("/cart");
    expect(getPostLoginPath("/auth/mfa?next=/admin")).toBe("/auth/mfa?next=/admin");
  });

  it("sends login, code and callback pages home instead of looping", () => {
    for (const next of ["/auth/login", "/auth/login?next=/cart", "/auth/verify?email=a@b.co", "/auth/callback"]) {
      expect(getPostLoginPath(next), next).toBe("/");
    }
  });

  it("is still open-redirect safe", () => {
    expect(getPostLoginPath("//evil.example")).toBe("/");
  });

  it("knows which pages show a signed-in person's data", () => {
    for (const p of ["/account", "/account/addresses", "/cart", "/checkout/success", "/orders/1", "/supplier/dashboard", "/admin"]) {
      expect(isSignedInOnlyPath(p), p).toBe(true);
    }
    for (const p of ["/", "/products/1", "/auth/login", "/accounts", "/carts"]) {
      expect(isSignedInOnlyPath(p), p).toBe(false);
    }
  });

  it("knows which pages are for signed-out visitors only", () => {
    expect(isSignedOutOnlyPath("/auth/login")).toBe(true);
    expect(isSignedOutOnlyPath("/auth/verify")).toBe(true);
    expect(isSignedOutOnlyPath("/auth/mfa")).toBe(false);
    expect(isSignedOutOnlyPath("/auth/error")).toBe(false);
    expect(isSignedOutOnlyPath("/auth/loginx")).toBe(false);
  });
});

describe("getSafeNextPath (post-login redirect, AUTH.md A-1)", () => {
  it("keeps same-site paths with their query and hash", () => {
    expect(getSafeNextPath("/account")).toBe("/account");
    expect(getSafeNextPath("/supplier/dashboard?tab=orders#top")).toBe("/supplier/dashboard?tab=orders#top");
  });

  it("falls back to / for empty or relative values", () => {
    expect(getSafeNextPath(null)).toBe("/");
    expect(getSafeNextPath(undefined)).toBe("/");
    expect(getSafeNextPath("")).toBe("/");
    expect(getSafeNextPath("account")).toBe("/");
  });

  it("rejects anything a browser would send to another site", () => {
    for (const evil of [
      "//evil.example",
      "/\\evil.example",
      "/\\/evil.example",
      "https://evil.example",
      "/\tevil.example",
      "/%0a/evil.example",
    ]) {
      const safe = getSafeNextPath(evil);
      expect(safe.startsWith("/"), evil).toBe(true);
      expect(safe.startsWith("//"), evil).toBe(false);
      expect(safe.includes("\\"), evil).toBe(false);
      expect(new URL(safe, "https://shop.example").origin, evil).toBe("https://shop.example");
    }
  });
});
