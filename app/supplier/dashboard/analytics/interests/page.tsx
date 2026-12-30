import { redirect } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { DashboardRangeFilter } from "@/components/dashboard/dashboard-range-filter";
import { InterestPeople } from "@/components/dashboard/interest-people";
import { ShareBars } from "@/components/dashboard/share-bars";
import { getSupplierContext } from "@/lib/auth/guard";
import { LOGIN_PATH } from "@/lib/auth/paths";
import { getAuthUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { DASHBOARD_RANGE_LABELS, parseDashboardRange, resolveRangeBounds } from "@/lib/supplier/analytics";
import { getDashboardStore } from "@/lib/supplier/dashboard-store";
import { getInterestPeople, type InterestPerson } from "@/lib/supplier/interest-analytics";
import { OTHER_INTEREST, getInterestOptions } from "@/shops/shared/interests";
import { SHOPS, isShopSlug } from "@/shops/shared/slugs";

const BASE = "/supplier/dashboard/analytics/interests";

/** "Which products do you sell most?": how often each category was chosen, and by whom. */
export default async function InterestAnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = parseDashboardRange((await searchParams).range ?? "lifetime");
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect(LOGIN_PATH);
  const ctx = await getSupplierContext(supabase, user.id);
  if (!ctx) redirect("/supplier/onboarding");
  const { store } = await getDashboardStore();
  if (!store || !isShopSlug(store.slug)) redirect("/supplier/dashboard");

  let people: InterestPerson[] | null = null;
  try {
    const { from, to } = resolveRangeBounds(range, new Date());
    people = await getInterestPeople(supabase, ctx.companyId, store.id, from, to);
  } catch (error) {
    console.error("Interest analytics failed:", (error as Error).message);
  }

  const options = await getInterestOptions(store.slug);
  const nameOf = (value: string) =>
    value === OTHER_INTEREST ? "Something else" : (options.find((o) => o.value === value)?.label ?? value.replaceAll("-", " "));
  const counts = new Map<string, number>();
  for (const person of people ?? []) for (const choice of person.choices) counts.set(choice, (counts.get(choice) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  const total = people?.length ?? 0;
  const signedIn = people?.filter((p) => p.phone || p.name).length ?? 0;

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">What customers sell</h1>
          <p className="text-sm text-muted-foreground">
            {DASHBOARD_RANGE_LABELS[range]} · {SHOPS[store.slug].label} · answers to “Which products do you sell most?”
          </p>
        </div>
        <DashboardRangeFilter range={range} base={BASE} />
      </div>

      {!people ? (
        <Alert variant="destructive">
          <AlertDescription>Could not load the answers. Refresh to try again.</AlertDescription>
        </Alert>
      ) : total === 0 ? (
        <Empty>
          <EmptyTitle>No answers in this period</EmptyTitle>
          <EmptyDescription>Core and Select ask each visitor once. Their answers appear here.</EmptyDescription>
        </Empty>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Categories chosen</CardTitle>
              <CardDescription>
                {total} {total === 1 ? "person" : "people"} answered: {signedIn} signed in, {total - signedIn} guests. One person can choose several.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ShareBars items={ranked.map(([value, count]) => ({ label: `${nameOf(value)} (${count})`, sharePct: Math.round((count / total) * 100) }))} of="people" />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Who chose what</CardTitle>
              <CardDescription>Newest first. A guest has no name or mobile, because they were not signed in.</CardDescription>
            </CardHeader>
            <CardContent>
              <InterestPeople people={people} names={ranked.map(([value]) => [value, nameOf(value)])} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
