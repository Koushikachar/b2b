export function listingPage(value?: string | string[]) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return 1
  const page = Number(value)
  return page <= Math.floor(2147483647 / 48) ? page : 1
}

export function listingPath(path: string, page: number) {
  return page > 1 ? path + "?page=" + page : path
}

export function listingTitle(title: string, page: number) {
  return page > 1 ? title + " - Page " + page : title
}
