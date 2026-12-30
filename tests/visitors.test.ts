import { describe, expect, it } from "vitest";
import { isCustomerVisit, mergeVisitors } from "@/lib/supplier/visitors";

const visit = (session_id: string, buyer_id: string | null = null) => ({ session_id, buyer_id });
const people = (rows: { session_id: string }[]) => new Set(rows.map((row) => row.session_id)).size;

describe("mergeVisitors", () => {
  it("counts a customer once, however many browsers and days they came with", () => {
    const [rows] = mergeVisitors([visit("a", "anu"), visit("b", "anu"), visit("c", "anu"), visit("d", "ravi")]);
    expect(people(rows)).toBe(2);
    expect(rows.every((row) => isCustomerVisit(row.session_id))).toBe(true);
  });

  it("gives the visits before signing in to the same customer", () => {
    const [rows] = mergeVisitors([visit("a"), visit("a", "anu"), visit("a")]);
    expect(people(rows)).toBe(1);
  });

  it("keeps guests apart and every view in the list", () => {
    const [rows] = mergeVisitors([visit("a"), visit("b"), visit("b")]);
    expect([rows.length, people(rows)]).toEqual([3, 2]);
    expect(isCustomerVisit(rows[0].session_id)).toBe(false);
  });

  it("recognises a returning customer from an earlier period on another phone", () => {
    const [now, before] = mergeVisitors([visit("new-phone", "anu")], [visit("old-phone", "anu")]);
    expect(now[0].session_id).toBe(before[0].session_id);
  });
});
