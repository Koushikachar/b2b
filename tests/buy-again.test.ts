import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUY_AGAIN_LIMIT, frequentProductIds, getBuyAgainProductIds } from "../lib/buyer/buy-again";

describe("getBuyAgainProductIds", () => {
  it("counts only paid, not cancelled orders of this buyer, in this shop", async () => {
    const rows = [
      { product_id: "paid", o: { buyer_id: "me", payment_status: "paid", status: "delivered", store_id: "core" } },
      { product_id: "unpaid", o: { buyer_id: "me", payment_status: "pending", status: "confirmed", store_id: "core" } },
      { product_id: "claimed", o: { buyer_id: "me", payment_status: "claimed", status: "confirmed", store_id: "core" } },
      { product_id: "cancelled", o: { buyer_id: "me", payment_status: "paid", status: "cancelled", store_id: "core" } },
      { product_id: "other", o: { buyer_id: "you", payment_status: "paid", status: "delivered", store_id: "core" } },
      { product_id: "select-shop", o: { buyer_id: "me", payment_status: "paid", status: "delivered", store_id: "select" } },
    ];
    let left = rows;
    const get = (r: (typeof rows)[number], col: string) => r.o[col.replace("orders.", "") as keyof (typeof r)["o"]];
    const query = {
      select: () => query,
      eq: (col: string, v: string) => ((left = left.filter((r) => get(r, col) === v)), query),
      neq: (col: string, v: string) => ((left = left.filter((r) => get(r, col) !== v)), query),
      order: () => query,
      limit: async () => ({ data: left, error: null }),
    };
    const client = { from: () => query } as unknown as SupabaseClient;
    expect(await getBuyAgainProductIds(client, "me", "core")).toEqual(["paid"]);
  });
});

describe("frequentProductIds (Frequently bought)", () => {
  it("is empty for an account with no orders", () => {
    expect(frequentProductIds([])).toEqual([]);
  });

  it("puts the most often ordered products first and lists each once", () => {
    const items = [
      { product_id: "p1" },
      { product_id: "p2" },
      { product_id: "p2" },
      { product_id: "p3" },
      { product_id: "p2" },
      { product_id: "p3" },
    ];
    expect(frequentProductIds(items)).toEqual(["p2", "p3", "p1"]);
  });

  it("breaks ties by the most recent order (input is newest first)", () => {
    const items = [{ product_id: "p3" }, { product_id: "p1" }, { product_id: "p3" }, { product_id: "p1" }];
    expect(frequentProductIds(items)).toEqual(["p3", "p1"]);
  });

  it("skips deleted products and stops at the limit", () => {
    const items = [{ product_id: null }, ...Array.from({ length: 20 }, (_, i) => ({ product_id: `p${i}` }))];
    const ids = frequentProductIds(items);
    expect(ids).toHaveLength(BUY_AGAIN_LIMIT);
    expect(ids[0]).toBe("p0");
  });
});
