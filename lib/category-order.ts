// Keep the JSON key in sync with set_category_product_order. JSON numbers sort numerically.
export function categoryRankColumn(id: string) {
  return "category_ranks->c" + id.replaceAll("-", "")
}
