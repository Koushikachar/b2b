/**
 * Buyers must have an SMS-verified number (owner request, 2026-12-03).
 * Suppliers, staff and admins are not blocked, and nobody is while SMS is off
 * (they would have no way to verify).
 */
export function needsVerifiedPhone(
  user: { user_type: string; isStaff?: boolean; phoneVerified: boolean } | null,
  smsEnabled: boolean,
): boolean {
  return Boolean(smsEnabled && user && user.user_type === "buyer" && !user.isStaff && !user.phoneVerified);
}
