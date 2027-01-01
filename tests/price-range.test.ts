import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getProducts } from "@/lib/storefront";

/** 1,500 products costing ₹1 to ₹1,500, answered 1,000 rows at a time like the real API. */
function fakeShop() {
  const all = Array.from({ length: 1500 }, (_, i) => ({ id: `p${String(i).padStart(4, "0")}`, price: i + 1 }));
  const asked: string[] = [];
  const from = (table: string) => {
    let rows = all;
    let range: [number, number] = [0, 999];
    const builder: Record<string, unknown> = {
      in: (_: string, ids: string[]) => ((rows = rows.filter((r) => ids.includes(r.id))), builder),
      gte: (_: string, n: number) => ((rows = rows.filter((r) => r.price >= n)), builder),
      lte: (_: string, n: number) => ((rows = rows.filter((r) => r.price <= n)), builder),
      range: (a: number, b: number) => ((range = [a, b]), builder),
      then: (done: (value: unknown) => unknown) => {
        asked.push(table);
        const data = rows.slice(range[0], range[1] + 1).map((r) =>
          table === "products" ? { id: r.id, supplier_id: null } : { product_id: r.id, customer_price: r.price },
        );
        return Promise.resolve({ data, count: rows.length, error: null }).then(done);
      },
    };
    for (const name of ["select", "eq", "order"]) builder[name] = () => builder;
    return builder;
  };
  return { client: { from } as unknown as SupabaseClient, asked };
}

describe("price filters and sorting in a shop with more than 1,000 products", () => {
  it("counts every product in the range", async () => {
    expect((await getProducts(fakeShop().client, { maxPrice: 1200 })).total).toBe(1200);
    expect((await getProducts(fakeShop().client, { minPrice: 1101, maxPrice: 1400 })).total).toBe(300);
  });

  it("sorts across the whole shop with a handful of requests", async () => {
    const { client, asked } = fakeShop();
    const page = await getProducts(client, { sort: "price_desc", perPage: 2 });
    expect(page.products.map((p) => p.id)).toEqual(["p1499", "p1498"]);
    expect(page.total).toBe(1500);
    expect(asked.length).toBeLessThanOrEqual(6);
  });
});
