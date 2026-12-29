import type { ShowcaseFlag } from "@/lib/storefront"

export const SHOWCASE_BATCH = 12
/** Select's rows start with these; the rest load at the first swipe. */
export const SELECT_ROW_FIRST = 6

/**
 * Home-page showcase tabs. A supplier switches a product into one from the
 * product form (Promotions); a tab with no products is hidden. `tile` is the
 * feature tile's gradient (semantic tokens only).
 */
export const SHOWCASES = {
  winning: {
    flag: "is_winning",
    title: "Winning Products",
    seoTitle: "Winning Products for Ecommerce Sellers – Direct2Hub",
    selectSeoTitle: "Winning Products at Wholesale Price | Direct2Hub Select",
    about: "A winning product is one that keeps selling in online stores. Sellers on Direct2Hub pick these, so you can start with items that already sell.",
    tab: "Winning",
    pitch: "Seller-picked products that sell well.",
    tile: "from-primary to-brand-700",
  },
  "hot-selling": {
    flag: "is_hot_selling",
    title: "Hot Selling Products",
    seoTitle: "Hot Selling Products for Ecommerce Sellers – Direct2Hub",
    selectSeoTitle: "Hot Selling Products at Wholesale Price | Direct2Hub Select",
    about: "A hot selling product is one that is moving fast right now. Sellers on Direct2Hub mark these, so you can list them while demand is high.",
    tab: "Hot Selling",
    pitch: "Popular picks moving fast right now.",
    tile: "from-destructive to-primary",
  },
} as const satisfies Record<string, { flag: ShowcaseFlag; title: string; seoTitle: string; selectSeoTitle: string; about: string; tab: string; pitch: string; tile: string }>

export type ShowcaseKind = keyof typeof SHOWCASES

export function isShowcaseKind(value: string): value is ShowcaseKind {
  return Object.hasOwn(SHOWCASES, value)
}
