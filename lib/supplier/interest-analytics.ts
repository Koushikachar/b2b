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
  /** Their page in Audience; null for guests. */
  customerId: string | null;
  name: string | null;
  phone: string | null;
  city: string | null;
  choices: string[];
  other: string | null;
  answeredAt: string;
};

type Customer = { id: string; buyer_id: string | null; name: string; phone: string | null; city: string | null };

/** Everyone in Audience, to name the people who answered. */
export const allCustomers = (supabase: SupabaseClient, supplierId: string) =>
  getAudienceCustomers(supabase, supplierId, { q: "", from: null, to: new Date() });

type QuestionAnswer = { buyer_id: string; question: string; answers: string[]; created_at: string };

/** One customer's answers to the short questions (lib/buyer/questions.ts), by question. */
export type QuestionPerson = Pick<InterestPerson, "key" | "customerId" | "name" | "phone" | "city"> & { answers: Record<string, string[]> };

/** Who answered the short questions, newest first. The questions are the same in every shop. */
export async function getQuestionPeople(supabase: SupabaseClient, from: Date | null, to: Date, customers: Promise<Customer[]>): Promise<QuestionPerson[]> {
  const rows = await fetchAllRows<QuestionAnswer>("Customer answers", (offset, limit) => {
    let query = supabase
      .from("buyer_answers")
      .select("buyer_id, question, answers, created_at")
      .lt("created_at", to.toISOString())
      .order("created_at", { ascending: false })
      .order("buyer_id")
      .order("question")
      .range(offset, limit);
    if (from) query = query.gte("created_at", from.toISOString());
    return query;
  });
  if (rows.length === 0) return [];
  const known = new Map((await customers).flatMap((c) => (c.buyer_id ? [[c.buyer_id, c] as const] : [])));
  const people = new Map<string, QuestionPerson>();
  for (const row of rows) {
    const customer = known.get(row.buyer_id);
    const person = people.get(row.buyer_id) ?? {
      key: row.buyer_id, customerId: customer?.id ?? null, name: customer?.name || null, phone: customer?.phone || null, city: customer?.city || null, answers: {},
    };
    person.answers[row.question] = row.answers;
    people.set(row.buyer_id, person);
  }
  return [...people.values()];
}

/** What one customer told us: categories per shop and their answers to the short questions. */
export async function getCustomerAnswers(supabase: SupabaseClient, supplierId: string, buyerId: string) {
  const { data: visits } = await supabase
    .from("storefront_events").select("session_id").eq("supplier_id", supplierId).eq("buyer_id", buyerId).order("created_at", { ascending: false }).limit(500);
  // Also what they chose as a guest, in a browser they later signed in with.
  const browsers = [...new Set((visits ?? []).map((v) => v.session_id as string))].filter((id) => /^[\w-]+$/.test(id)).slice(0, 40);
  const [chosen, answered] = await Promise.all([
    supabase.from("shop_interests").select("choice, other_text, store:store_id(name), buyer_id")
      .or([`buyer_id.eq.${buyerId}`, ...(browsers.length > 0 ? [`and(buyer_id.is.null,visitor_id.in.(${browsers.join(",")}))`] : [])].join(",")),
    supabase.from("buyer_answers").select("question, answers").eq("buyer_id", buyerId),
  ]);
  if (chosen.error || answered.error) console.error("getCustomerAnswers failed:", chosen.error?.code ?? answered.error?.code);
  const categories = new Map<string, Set<string>>();
  for (const row of (chosen.data ?? []) as unknown as { choice: string; other_text: string | null; store: { name: string } | null }[]) {
    const shop = row.store?.name ?? "Shop";
    categories.set(shop, (categories.get(shop) ?? new Set()).add(row.other_text ? `“${row.other_text}”` : row.choice));
  }
  return {
    categories: [...categories].map(([shop, choices]) => ({ shop, choices: [...choices] })),
    answers: Object.fromEntries((answered.data ?? []).map((row) => [row.question as string, row.answers as string[]])) as Record<string, string[]>,
  };
}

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
      person = { key, customerId: customer?.id ?? null, name: customer?.name || null, phone: customer?.phone || null, city: customer?.city || null, choices: [], other: null, answeredAt: answer.created_at };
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
  customersPromise: Promise<Customer[]>,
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
    customersPromise,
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
