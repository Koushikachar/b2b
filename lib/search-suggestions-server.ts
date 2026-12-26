import { unstable_cache } from "next/cache";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import { previewClientFor } from "@/shops/shared/current-shop";
import {
  escapeIlikePattern,
  SUGGEST_CATEGORY_LIMIT,
  SUGGEST_PRODUCT_LIMIT,
  type SearchSuggestResponse,
} from "./search-suggest";

/**
 * Cached suggestion reads for `/api/search/suggest`.
 *
 * Mirrors `lib/storefront-cache.ts`: builds its own cookie-less anon client
 * internally so the function is cacheable (the cookie-bound client in
 * `lib/supabase/server.ts` would opt out of the Data Cache). RLS still
 * applies, and the predicates match the storefront listing exactly
 * (approved / not-hidden products, active categories), whose policies grant
 * anon and authenticated the same SELECT — so one shared cache entry is
 * correct for every caller.
 *
 * Entries live 60 seconds: popular prefixes ("cotton", "steel") are served
 * from memory across shoppers and keystrokes, while new approvals surface
 * within a minute.
 */
function makePublicClient() {
  return createAnonClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

async function fetchSuggestions(
  query: string,
  storeId: string,
  client: ReturnType<typeof makePublicClient> = makePublicClient(),
): Promise<SearchSuggestResponse> {
  const pattern = `%${escapeIlikePattern(query)}%`;
  const supabase = client;

  const [productsRes, categoriesRes, stockedRes] = await Promise.all([
    supabase.rpc("list_storefront_products", {
      p_query: query,
      p_sort: "relevance",
      p_limit: SUGGEST_PRODUCT_LIMIT,
      p_store_id: storeId,
    }),
    supabase
      .from("categories")
      .select("id, name, slug")
      .eq("is_active", true)
      .ilike("name", pattern)
      .order("name"),
    supabase.from("category_store_product_counts").select("category_id").eq("store_id", storeId).gt("product_count", 0),
  ]);

  // Degrade to whatever half succeeded: a suggestions dropdown must never
  // break typing. Failures are logged server-side for debugging.
  if (productsRes.error) {
    console.error("[search-suggest] products query failed:", productsRes.error.message);
  }
  if (categoriesRes.error) {
    console.error("[search-suggest] categories query failed:", categoriesRes.error.message);
  }

  // Only categories with products in this shop: the shops never mix.
  const stocked = new Set((stockedRes.data ?? []).map((row) => row.category_id as string));
  const items = ((productsRes.data as { items?: { id: string; title: string }[] } | null)?.items ?? []);
  return {
    products: items.map(({ id, title }) => ({ id, title })),
    categories: ((categoriesRes.data ?? []) as SearchSuggestResponse["categories"])
      .filter((category) => stocked.has(category.id))
      .slice(0, SUGGEST_CATEGORY_LIMIT),
  };
}

const cachedSuggestions = unstable_cache(
  (query: string, storeId: string) => fetchSuggestions(query, storeId),
  ["search-suggest"],
  { revalidate: 60 },
);

/** Shared cache for everyone; a closed shop's preview accounts read with their own session. */
export async function getCachedSuggestions(query: string, storeId: string): Promise<SearchSuggestResponse> {
  const preview = await previewClientFor(storeId);
  return preview
    ? fetchSuggestions(query, storeId, preview as unknown as ReturnType<typeof makePublicClient>)
    : cachedSuggestions(query, storeId);
}
