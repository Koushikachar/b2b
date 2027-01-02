import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CustomRange } from "@/components/dashboard/custom-range";
import {
  DASHBOARD_RANGES,
  DASHBOARD_RANGE_LABELS,
  type DashboardRange,
} from "@/lib/supplier/analytics";

/**
 * Date-range presets as link buttons, then any dates (same GET-searchParams pattern as the
 * product tabs). Charts + metrics below
 * read the same `?range=` value.
 */
export function DashboardRangeFilter({
  range,
  base = "/supplier/dashboard",
  keep = {},
}: {
  range: DashboardRange;
  /** Page the preset links point at (shares the same `?range=` contract). */
  base?: string;
  /** Other filters of the page that a new date range must not drop. */
  keep?: Record<string, string>;
}) {
  return (
    <nav aria-label="Date range" className="flex flex-wrap gap-1.5">
      {DASHBOARD_RANGES.map((preset) => (
        <Button
          key={preset}
          render={<Link href={`${base}?${new URLSearchParams({ ...keep, range: preset })}`} />}
          nativeButton={false}
          variant={preset === range ? "default" : "outline"}
          size="sm"
        >
          {DASHBOARD_RANGE_LABELS[preset]}
        </Button>
      ))}
      <CustomRange key={range} range={range} base={base} keep={keep} />
    </nav>
  );
}
