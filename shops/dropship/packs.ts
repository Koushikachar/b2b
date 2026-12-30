/** One recharge of Dropship credits. 1 credit = ₹1. The database has the same limits (credit_purchases). */
export const MIN_RECHARGE = 500;
export const MAX_RECHARGE = 10000;
/** Quick choices; any whole amount between the limits works. */
export const CREDIT_PACKS: readonly number[] = [500, 1000, 2500, 5000, 10000];

export function isRechargeAmount(amount: unknown): amount is number {
  return Number.isInteger(amount) && (amount as number) >= MIN_RECHARGE && (amount as number) <= MAX_RECHARGE;
}
