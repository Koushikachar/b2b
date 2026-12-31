// Paginated reads for server-side analytics.
//
// PostgREST caps every response at the project's `max_rows` setting (1,000 in
// supabase/config.toml). A single `.limit(10000)` therefore silently returns
// 1,000 rows and undercounts every total built from it. Callers page with
// `.range()` until a short page arrives, and fail loudly instead of rendering a
// number we know is truncated. The first page is read alone (most lists fit in it);
// the rest are read together, because waiting for each in turn took over a second.

export const SUPABASE_PAGE_SIZE = 1000;
export const SUPABASE_MAX_ANALYTICS_ROWS = 50_000;
const PAGES_AT_ONCE = 6;

type PageResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

export async function fetchAllRows<T>(
  label: string,
  run: (from: number, to: number) => PromiseLike<PageResult<T>>,
  options: {
    pageSize?: number;
    maxRows?: number;
  } = {},
): Promise<T[]> {
  const pageSize = options.pageSize ?? SUPABASE_PAGE_SIZE;
  const maxRows = options.maxRows ?? SUPABASE_MAX_ANALYTICS_ROWS;
  const rows: T[] = [];

  for (let offset = 0; ; offset = rows.length) {
    const pages = await Promise.all(
      Array.from({ length: offset === 0 ? 1 : PAGES_AT_ONCE }, (_, i) =>
        run(offset + i * pageSize, offset + (i + 1) * pageSize - 1),
      ),
    );
    for (const { data, error } of pages) {
      if (error) {
        throw new Error(`${label} query failed: ${error.message}`);
      }
      const page = data ?? [];
      rows.push(...page);
      // A short page is the last one: what was asked past it is not looked at.
      if (page.length < pageSize) return rows;
      if (rows.length >= maxRows) {
        throw new Error(
          `${label} exceeds ${maxRows.toLocaleString("en-IN")} rows; narrow the date range.`,
        );
      }
    }
  }
}
