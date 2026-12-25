/** Room for cushioning: half an inch on every side of the item. */
const CUSHION_INCH = 1

/** "10 x 8 x 4 inch … box" as [10, 8, 4]; null for bags, sheets, rolls and products with sizes to choose. */
export function boxSize(title: string): number[] | null {
  const match = title.match(/^([\d.]+) x ([\d.]+) x ([\d.]+) inch .*\bbox\b/i)
  return match ? match.slice(1).map(Number) : null
}

const volume = (size: number[]) => size[0] * size[1] * size[2]
const largestFirst = (size: number[]) => [...size].sort((a, b) => b - a)

/**
 * Boxes the item goes in (turned any way round), smallest first: those with room for
 * cushioning, and the tighter ones that hold it without.
 */
export function boxesThatFit<T extends { title: string }>(products: T[], itemInches: number[]): { padded: T[]; snug: T[] } {
  const item = largestFirst(itemInches)
  const holds = (size: number[], extra: number) => largestFirst(size).every((side, i) => side >= item[i] + extra)
  const boxes = products
    .flatMap((product) => {
      const size = boxSize(product.title)
      return size && holds(size, 0) ? [{ product, volume: volume(size), padded: holds(size, CUSHION_INCH) }] : []
    })
    .sort((a, b) => a.volume - b.volume)
  const pick = (padded: boolean) => boxes.filter((box) => box.padded === padded).map((box) => box.product)
  return { padded: pick(true), snug: pick(false) }
}

/** Free room on the longest, middle and shortest side once the item is in, in inches. */
export function spareRoom(box: number[], itemInches: number[]): number[] {
  const item = largestFirst(itemInches)
  return largestFirst(box).map((side, i) => Math.round((side - item[i]) * 10) / 10)
}

/** "7 x 4 x 2 inch mailer box (100 boxes)" as "mailer box": the product without its size, colour and pack. */
const kindOf = (title: string) => title.replace(/\s*\(.*\)\s*$/, "").toLowerCase().split(/\s+/).slice(-2).join(" ")

/** The sizes a title starts with, longest first; empty for products chosen by colour. */
const sidesOf = (title: string) => (title.match(/^[\d.]+(?: x [\d.]+)*/)?.[0] ?? "").split(" x ").map(Number).filter(Boolean).sort((a, b) => b - a)

/** Same kind first, the nearest size on top; the rest keep their order after them. */
export function closestProducts<T extends { title: string }>(title: string, products: T[]): T[] {
  const kind = kindOf(title)
  const sides = sidesOf(title)
  const distance = (other: string) => {
    if (kindOf(other) !== kind) return 1000
    const others = sidesOf(other)
    if (others.length !== sides.length) return 100
    return sides.reduce((sum, side, i) => sum + Math.abs(Math.log(others[i] / side)), 0)
  }
  return products
    .map((product) => ({ product, distance: distance(product.title) }))
    .sort((a, b) => a.distance - b.distance)
    .map(({ product }) => product)
}

/** Package prices are shown the way the customer pays them: GST included. */
export function priceWithGst(price: number, gstRate: number | null | undefined): number {
  return Math.round(price * (100 + Number(gstRate ?? 0)) + Number.EPSILON) / 100
}

/** "₹3,322.20", or "₹350" for whole rupees. */
export function packRupees(price: number): string {
  return `₹${price.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(price) ? 0 : 2, maximumFractionDigits: 2 })}`
}

/** "White / 100 boxes" as "100 boxes". */
export function packText(label: string): string {
  return label.match(/\b\d+ (?:box|bag|roll|sheet)(?:e?s)\b/i)?.[0] ?? "this pack"
}

/** How much you buy comes after what you buy, whatever order the database returns. */
export function sortPackGroups<T extends { name: string }>(groups: T[]): T[] {
  const amount = (group: T) => Number(["Pack", "Weight", "Length"].includes(group.name))
  return [...groups].sort((a, b) => amount(a) - amount(b))
}

/** Card prices: the lowest pack and, when packs are counted, the lowest price per piece. */
export type PackPrice = { from: number; piece: PiecePrice | null }

export type PiecePrice = { price: number; unit: string }

/** "White / 100 boxes" at ₹667 as ₹6.67 per box; null when the text names no pack of several pieces. */
export function piecePrice(packText: string, packPrice: number | null | undefined): PiecePrice | null {
  const match = packText.match(/\b(\d+) (box|bag|roll|sheet)(?:e?s)\b/i)
  const pieces = match ? Number(match[1]) : 0
  if (pieces < 2 || !packPrice) return null
  return { price: Math.round((packPrice / pieces) * 100) / 100, unit: match![2].toLowerCase() }
}

/** The lowest price per piece over a product's packs (its title names the pack when there are no options). */
export function lowestPiecePrice(
  title: string,
  packPrice: number | null | undefined,
  options: { label: string; price: number | null | undefined }[],
): PiecePrice | null {
  // Options that are only a colour or ply: the title names the pack.
  const all = options.length > 0 ? options.map((o) => piecePrice(o.label, o.price) ?? piecePrice(title, o.price)) : [piecePrice(title, packPrice)]
  const priced = all.filter((p): p is PiecePrice => p !== null)
  // Mixed packs and single pieces have no common "per box" price.
  return priced.length === all.length ? priced.reduce((low, p) => (p.price < low.price ? p : low)) : null
}
