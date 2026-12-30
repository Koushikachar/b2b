type Visit = { session_id: string; buyer_id: string | null };

const CUSTOMER = "customer:";

/**
 * One person is one visitor. Until 2026-12-30 the visitor cookie ended with the browser, and it
 * differs per phone or computer, so a signed-in customer had many visitor ids. Every visit of an
 * id that belongs to a customer gets that customer's id; guests keep the id of their browser.
 * Lists that are compared with each other are merged together.
 */
export function mergeVisitors<T extends Visit>(...lists: T[][]): T[][] {
  const owner = new Map<string, string>();
  for (const list of lists) {
    for (const row of list) if (row.buyer_id) owner.set(row.session_id, row.buyer_id);
  }
  return lists.map((list) =>
    list.map((row) => {
      const buyer = row.buyer_id ?? owner.get(row.session_id);
      return buyer ? { ...row, session_id: `${CUSTOMER}${buyer}` } : row;
    }),
  );
}

/** After mergeVisitors: a signed-in customer, not a guest. */
export const isCustomerVisit = (sessionId: string) => sessionId.startsWith(CUSTOMER);
