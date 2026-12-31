import { expect, it, vi } from "vitest";

vi.mock("@/lib/supplier/customer-queries", () => ({ getAudienceCustomers: async () => [] }));
import { groupByPerson } from "@/lib/supplier/interest-analytics";

const answer = (visitor_id: string, choice: string, buyer_id: string | null = null, other_text: string | null = null) => ({
  visitor_id, choice, buyer_id, other_text, created_at: "2026-12-30T10:00:00Z",
});
const anu = { id: "customer-1", buyer_id: "anu", name: "Anu", phone: "9876543210", city: "Surat" };

it("shows one line per person with everything they chose", () => {
  const people = groupByPerson(
    [answer("phone", "kitchen", "anu"), answer("phone", "toys", "anu"), answer("laptop", "kitchen", "anu"), answer("guest", "other", null, "Books")],
    new Map(),
    [anu],
  );
  expect(people).toHaveLength(2);
  expect(people[0]).toMatchObject({ customerId: "customer-1", name: "Anu", phone: "9876543210", choices: ["kitchen", "toys"] });
  expect(people[1]).toMatchObject({ customerId: null, name: null, phone: null, choices: ["other"], other: "Books" });
});

it("knows a guest who signed in later in the same browser", () => {
  expect(groupByPerson([answer("phone", "toys")], new Map([["phone", "anu"]]), [anu])[0].name).toBe("Anu");
});
