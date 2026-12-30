import { expect, it } from "vitest";
import { mustSignIn, productsAfter } from "@/lib/guest-look";

const open = (...paths: string[]) => paths.reduce<string[]>(productsAfter, []);

it("lets a guest look at three products and asks at the fourth", () => {
  const three = open("/select", "/select/products/1", "/core/products/2", "/select/products", "/package/products/3");
  expect(mustSignIn(three, "/package/products/3")).toBe(false);
  const four = productsAfter(three, "/select/products/4");
  expect(mustSignIn(four, "/select/products/4")).toBe(true);
});

it("does not count the same product twice", () => {
  expect(open("/select/products/1", "/select/products/1", "/select/products/1")).toEqual(["1"]);
});

it("asks on every shop page after that, never on information or sign-in pages", () => {
  const over = open("/select/products/1", "/select/products/2", "/select/products/3", "/select/products/4");
  for (const path of ["/select", "/core/products", "/category/toys", "/stores", "/under/99"]) expect(mustSignIn(over, path), path).toBe(true);
  for (const path of ["/privacy", "/terms", "/contact", "/faq", "/about", "/services", "/auth/login"]) expect(mustSignIn(over, path), path).toBe(false);
});
