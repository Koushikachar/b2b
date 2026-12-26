/** The same items in a random order: a different pick on every visit. */
export function shuffled<T>(list: readonly T[]): T[] {
  return list.map((item) => ({ item, order: Math.random() })).sort((a, b) => a.order - b.order).map(({ item }) => item)
}
