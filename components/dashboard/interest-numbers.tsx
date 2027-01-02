import { ShoppingBag01Icon, ShoppingCartCheck01Icon, ViewIcon } from "@hugeicons/core-free-icons"
import { KpiStat } from "@/components/dashboard/kpi-stat"
import { createClient } from "@/lib/supabase/server"
import { rangeLabel, resolveRangeBounds, type DashboardRange } from "@/lib/supplier/analytics"
import { getProductInterest } from "@/lib/supplier/viewed-products"

/** What people looked at, put in a cart and took to the checkout; each number opens its list for the same dates. */
export async function InterestNumbers({ supplierId, storeId, range }: { supplierId: string; storeId: string; range: DashboardRange }) {
  const supabase = await createClient()
  const { from, to } = resolveRangeBounds(range)
  let started = supabase
    .rpc("platform_checkouts", { p_company: supplierId, p_store: storeId }, { head: true, count: "exact" })
    .eq("team", false)
    .lt("updated_at", to.toISOString())
  if (from) started = started.gte("updated_at", from.toISOString())
  const [products, { count, error }] = await Promise.all([
    getProductInterest(supabase, supplierId, range, storeId).catch((problem: Error) => {
      console.error("Interest numbers failed:", problem.message)
      return null
    }),
    started,
  ])
  if (error) console.error("Checkout count failed:", error.message)
  const sum = (key: "views" | "adds") => products?.reduce((total, p) => total + p[key], 0).toLocaleString("en-IN") ?? "–"
  const distinct = (key: "views" | "adds") => `${products?.filter((p) => p[key] > 0).length.toLocaleString("en-IN") ?? "–"} products`
  const query = `?${new URLSearchParams({ range })}`
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <KpiStat label="Product views" value={sum("views")} caption={`${distinct("views")} · ${rangeLabel(range, true)}`} icon={ViewIcon} href={`/supplier/dashboard/analytics/views${query}`} />
      <KpiStat label="Added to cart" value={sum("adds")} caption={`${distinct("adds")} · ${rangeLabel(range, true)}`} icon={ShoppingBag01Icon} accent="info" href={`/supplier/dashboard/carts${query}`} />
      <KpiStat label="Checkouts started" value={count ?? "–"} caption="Recorded from 2 Jan 2027" icon={ShoppingCartCheck01Icon} accent="success" href={`/supplier/dashboard/checkouts${query}`} />
    </div>
  )
}
