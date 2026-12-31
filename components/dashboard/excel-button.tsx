import { HugeiconsIcon } from "@hugeicons/react"
import { Download01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"

/** Downloads what the page shows as an Excel file; `query` holds the page's filters. */
export function ExcelButton({ report, query = {} }: { report: string; query?: Record<string, string | undefined> }) {
  const params = new URLSearchParams(Object.entries(query).flatMap(([key, value]) => (value ? [[key, value]] : [])))
  return (
    <Button render={<a href={`/supplier/dashboard/export/${report}?${params}`} download />} nativeButton={false} variant="outline" size="sm">
      <HugeiconsIcon icon={Download01Icon} strokeWidth={2} aria-hidden />
      Excel
    </Button>
  )
}
