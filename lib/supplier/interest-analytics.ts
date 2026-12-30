// Who answered "Which products do you sell most?" and what they chose, for one shop.
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { getAudienceCustomers } from "@/lib/supplier/customer-queries";

export type InterestAnswer = {
  visitor_id: string;
  choice: string;
  other_text: string | null;
  buyer_id: string | null;
  created_at: string;
};

/** One person's answer. Guests have no name or mobile: they were not signed in. */
export type InterestPerson = {
  key: string;
  name: string | null;
  phone: string | null;
  city: string | null;
  choices: string[];
  other: string | null;
  answeredAt: string;
};

type Customer = { buyer_id: string | null; name: string; phone: string | null; city: string | null };

/** Answers (newest first) to people: a customer who answered on two phones is one person. */
export function groupByPerson(answers: InterestAnswer[], ownerOf: Map<string, string>, customers: Customer[]): InterestPerson[] {
  const known = new Map(customers.flatMap((c) => (c.buyer_id ? [[c.buyer_id, c] as const] : [])));
  const people = new Map<string, InterestPerson>();
  for (const answer of answers) {
    const buyer = answer.buyer_id ?? ownerOf.get(answer.visitor_id) ?? null;
    const key = buyer ?? answer.visitor_id;
    let person = people.get(key);
    if (!person) {
      const customer = buyer ? known.get(buyer) : undefined;
      person = { key, name: customer?.name || null, phone: customer?.phone || null, city: customer?.city || null, choices: [], other: null, answeredAt: answer.created_at };
      people.set(key, person);
    }
    if (!person.choices.includes(answer.choice)) person.choices.push(answer.choice);
    person.other ??= answer.other_text;
  }
  return [...people.values()];
}

export async function getInterestPeople(
  supabase: SupabaseClient,
  supplierId: string,
  storeId: string,
  from: Date | null,
  to: Date,
): Promise<InterestPerson[]> {
  const answers = await fetchAllRows<InterestAnswer>("Shop interests", (offset, limit) => {
    let query = supabase
      .from("shop_interests")
      .select("visitor_id, choice, other_text, buyer_id, created_at")
      .eq("store_id", storeId)
      .lt("created_at", to.toISOString())
      .order("created_at", { ascending: false })
      .order("visitor_id")
      .order("choice")
      .range(offset, limit);
    if (from) query = query.gte("created_at", from.toISOString());
    return query;
  });
  if (answers.length === 0) return [];

  // Answered as a guest, signed in later in the same browser: the visits know who it was.
  const guests = [...new Set(answers.filter((a) => !a.buyer_id).map((a) => a.visitor_id))];
  const batches = Array.from({ length: Math.ceil(guests.length / 100) }, (_, i) => guests.slice(i * 100, i * 100 + 100));
  const [customers, ...visits] = await Promise.all([
    getAudienceCustomers(supabase, supplierId, { q: "", from: null, to }),
    ...batches.map((batch) =>
      fetchAllRows<{ session_id: string; buyer_id: string }>("Shop interest visitors", (offset, limit) =>
        supabase
          .from("storefront_events")
          .select("session_id, buyer_id")
          .eq("supplier_id", supplierId)
          .in("session_id", batch)
          .not("buyer_id", "is", null)
          .order("id")
          .range(offset, limit),
      ),
    ),
  ]);
  return groupByPerson(answers, new Map(visits.flat().map((v) => [v.session_id, v.buyer_id])), customers);
}
