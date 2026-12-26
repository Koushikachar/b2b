/**
 * What to change in Package's stock after reading the packaging partner's feed.
 *
 * links: [{ product_id, variant_id | null, source_id, available }], where
 * `available` is what the feed said last time. Only options whose answer changed
 * since then are touched, so a stock change made by hand in the dashboard stays
 * until the partner's own stock changes.
 *
 * @param {{ product_id: string, variant_id: string | null, source_id: number, available: boolean }[]} links
 * @param {Map<number, boolean>} feed source id -> available
 */
export function planStock(links, feed) {
  const known = links.filter((l) => feed.has(l.source_id)).length;
  // A half-loaded or changed feed must never empty the shop.
  if (links.length === 0 || known < links.length * 0.9) return { skip: `feed has only ${known} of ${links.length} options` };

  // Gone from the feed: no longer sold.
  const next = links.map((l) => ({ ...l, available: feed.get(l.source_id) ?? false }));
  const changed = next.filter((l, i) => l.available !== links[i].available);
  if (changed.length > links.length * 0.3) return { skip: `${changed.length} options changed at once` };

  /** A product is sold out when none of its options can be bought. */
  const openProducts = (rows) => new Set(rows.filter((l) => l.available).map((l) => l.product_id));
  const before = openProducts(links);
  const after = openProducts(next);
  const products = [...new Set(changed.map((l) => l.product_id))];
  const variants = (available) => changed.filter((l) => l.variant_id && l.available === available).map((l) => l.variant_id);
  return {
    links: next,
    changed: changed.length,
    variantsIn: variants(true),
    variantsOut: variants(false),
    productsIn: products.filter((id) => !before.has(id) && after.has(id)),
    productsOut: products.filter((id) => before.has(id) && !after.has(id)),
  };
}
