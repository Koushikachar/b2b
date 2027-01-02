const round = (value: number) => Math.round(value * 100) / 100

export type ProfitInput = {
  /** Price per piece here, before GST. */
  buy: number
  /** Product GST in percent; paid on top of the price. */
  gstRate: number
  /** What the reseller's customer pays per piece. */
  sell: number
  /** Selling site's fee, percent of the selling price. */
  feePct: number
  /** Delivery, packing, ads and so on, per piece. */
  other: number
  pieces: number
}

/** What a reseller keeps, in rupees. GST on their own sale and returns are not in it. */
export function resellerProfit({ buy, gstRate, sell, feePct, other, pieces }: ProfitInput) {
  const cost = round(buy * (1 + gstRate / 100))
  const fee = round((sell * feePct) / 100)
  const perPiece = round(sell - cost - fee - other)
  return { cost, fee, perPiece, marginPct: sell > 0 ? Math.round((perPiece / sell) * 100) : 0, total: round(perPiece * pieces) }
}
