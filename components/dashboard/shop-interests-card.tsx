import Link from "next/link"
import { ShareBars } from "@/components/dashboard/share-bars"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { createClient } from "@/lib/supabase/server"
import { OTHER_INTEREST, getInterestOptions } from "@/shops/shared/interests"
import type { ShopSlug } from "@/shops/shared/slugs"

/** Answers to the storefront question "Which products do you sell most?", for the shop open in the dashboard. */
export async function ShopInterestsCard({ storeId, shop }: { storeId: string; shop: ShopSlug }) {
  const supabase = await createClient()
  const [{ data, error }, options] = await Promise.all([
    // shortcut: the newest 1,000 answers (the API's limit); count in the database when a shop has more.
    supabase.from("shop_interests").select("visitor_id, choice, other_text").eq("store_id", storeId).order("created_at", { ascending: false }).limit(1000),
    getInterestOptions(shop),
  ])
  if (error) console.error("Shop interests query failed:", error.code)
  const answers = (data ?? []) as { visitor_id: string; choice: string; other_text: string | null }[]

  // One visitor can choose several.
  const visitors = new Set(answers.map((answer) => answer.visitor_id)).size
  const counts = new Map<string, number>()
  for (const { choice } of answers) counts.set(choice, (counts.get(choice) ?? 0) + 1)
  const nameOf = (value: string) =>
    value === OTHER_INTEREST ? "Something else" : (options.find((option) => option.value === value)?.label ?? value.replaceAll("-", " "))
  const items = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([value, count]) => ({ label: `${nameOf(value)} (${count})`, sharePct: Math.round((count / visitors) * 100) }))
  const others = [...new Set(answers.flatMap(({ other_text }) => (other_text ? [other_text] : [])))].slice(0, 12)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{shop === "ecom-package" ? "What packaging customers use" : "What your customers sell"}</CardTitle>
        <CardDescription>
          {error
            ? "Could not load the answers. Refresh to try again."
            : answers.length > 0
              ? `${visitors} visitor${visitors === 1 ? "" : "s"} answered the question on your shop`
              : "Answers to the question visitors get on your shop will appear here."}
        </CardDescription>
      </CardHeader>
      {items.length > 0 ? (
        <CardContent className="flex flex-col gap-4">
          <ShareBars items={items.slice(0, 5)} of="visitors" />
          {others.length > 0 ? (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">They also wrote:</span> {others.join(", ")}
            </p>
          ) : null}
          <Link href="/supplier/dashboard/analytics/interests" className="text-sm font-semibold text-primary hover:underline">
            See everyone and what they chose
          </Link>
        </CardContent>
      ) : null}
    </Card>
  )
}
