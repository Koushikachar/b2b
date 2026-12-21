import { describe, expect, it } from "vitest";
import { SORT_COLUMNS } from "../components/dashboard/product-sort";

// Imports keep their draft date; "newest" must mean newest published (listed_at).
describe("newest first", () => {
  it("sorts the dashboard by the date a product was listed", () => {
    expect(SORT_COLUMNS.newest).toEqual({ column: "listed_at", ascending: false });
    expect(SORT_COLUMNS.oldest).toEqual({ column: "listed_at", ascending: true });
  });
});
