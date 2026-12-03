/**
 * Direct2Hub's own company. The database holds the real rule
 * (internal.is_platform_owner); this only decides which buttons to show.
 */
export const PLATFORM_COMPANY_ID = "0d7e57e1-afa2-46ea-937d-49b06edc360a";

/** Most money one wallet change can move (also checked by the database). */
export const WALLET_MAX_CHANGE = 50000;

/** Suspend buyers and change their wallets: only Direct2Hub's owner. */
export function canBlockBuyers(ctx: { companyId: string; role: string } | null): boolean {
  return ctx?.companyId === PLATFORM_COMPANY_ID && ctx.role === "owner";
}

export function isBan(until: string): boolean {
  return new Date(until).getUTCFullYear() >= 2999;
}

/** "Banned" or "Suspended to 10 Dec" for a block end date. */
export function blockLabel(until: string, format: (iso: string) => string): string {
  return isBan(until) ? "Banned" : `Suspended to ${format(until)}`;
}
