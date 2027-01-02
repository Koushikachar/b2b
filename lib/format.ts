// Shared formatting helpers (Indian locale). Dependency-free so they
// unit-test in isolation and can be used from any domain.

/** ₹ with Indian digit grouping: ₹11,57,449. */
export function formatRupees(value: number): string {
  return `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** Money in a shop: rupees, or credits in Dropship (1 credit = ₹1). */
export function formatMoney(value: number, credits: boolean): string {
  if (!credits) return formatRupees(value);
  return `${formatRupees(value).slice(1)} ${value === 1 ? "credit" : "credits"}`;
}

/** Plain Indian grouping without the symbol (chart axes, compact labels). */
export function formatIndianNumber(value: number): string {
  return value.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

/**
 * Availability copy for a stock count. The supplier product form no longer
 * collects stock, so zero (or null) means "not specified" and reads as made to
 * order rather than out of stock.
 */
export function stockLabel(stock: number | null | undefined): string {
  const qty = stock ?? 0;
  return qty > 0 ? `${formatIndianNumber(qty)} in stock` : "Made to order";
}

/** "12 Oct 2026" style date used across dashboards. */
export function formatDateMed(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const IST_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const IST_CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "2 Jan 2027, 3:40 pm" in India. Put together by hand: browsers and the server differ in how they write "pm". */
export function formatDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  const [hour, minute] = IST_CLOCK.format(date).split(":");
  return `${formatDateMed(date)}, ${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "am" : "pm"}`;
}

/** Day and time for Excel, which sorts correctly as text: "2027-01-02 15:40". */
export function istStamp(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return `${istDay(date)} ${IST_CLOCK.format(date)}`;
}

/** The Indian calendar day as YYYY-MM-DD (toISOString gives the UTC day). */
export function istDay(value: Date = new Date()): string {
  return IST_DAY.format(value);
}

/** Whole-number discount of `price` against a higher MRP, else 0. */
export function discountPercent(mrp: number | null | undefined, price: number | null | undefined): number {
  if (mrp == null || price == null || !(mrp > price) || price <= 0) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}
