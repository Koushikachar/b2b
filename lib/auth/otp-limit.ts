/**
 * Per-number SMS code limits, on top of Supabase's own (60 s between codes,
 * a site-wide hourly cap): how many codes a number gets, and how many wrong
 * tries each code allows, plus how many codes one visitor (IP) may ask for.
 *
 * shortcut: counted in this process's memory (one pm2 process); counts reset
 * on restart. Move to the database before running several processes.
 */
export const OTP_LIMITS = {
  send: { max: 5, windowMs: 60 * 60_000 },
  verify: { max: 5, windowMs: 15 * 60_000 },
  // Loose: many phones share one mobile-network address.
  ip: { max: 20, windowMs: 60 * 60_000 },
} as const;
type Kind = keyof typeof OTP_LIMITS;
type Bucket = { count: number; resetAt: number };

const MAX_TRACKED = 5_000;
// On globalThis: the SMS hook route and the server actions are bundled apart.
const store = globalThis as unknown as { __otpLimit?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = (store.__otpLimit ??= new Map());

const live = (kind: Kind, phone: string, now: number) => {
  const bucket = buckets.get(`${kind}:${phone}`);
  return bucket && bucket.resetAt > now ? bucket : undefined;
};

export function isOtpLimited(kind: Kind, phone: string, now = Date.now()): boolean {
  return (live(kind, phone, now)?.count ?? 0) >= OTP_LIMITS[kind].max;
}

export function countOtp(kind: Kind, phone: string, now = Date.now()): void {
  const bucket = live(kind, phone, now);
  if (bucket) {
    bucket.count += 1;
    return;
  }
  if (buckets.size >= MAX_TRACKED) {
    for (const [key, b] of buckets) if (b.resetAt <= now) buckets.delete(key);
    // Still full: drop the oldest.
    if (buckets.size >= MAX_TRACKED) buckets.delete(buckets.keys().next().value as string);
  }
  buckets.set(`${kind}:${phone}`, { count: 1, resetAt: now + OTP_LIMITS[kind].windowMs });
}

export function clearOtpCount(kind: Kind, phone: string): void {
  buckets.delete(`${kind}:${phone}`);
}

/** Test seam. */
export function resetOtpLimits(): void {
  buckets.clear();
}
