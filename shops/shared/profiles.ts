/**
 * Direct2Hub store programmes (D2H Core, D2H Select, …). These are business
 * programmes rather than supplier rows, so their copy and terms live here.
 * Product counts and catalogues on the pages come from real catalogue reads.
 */

export type StoreFeature = { title: string; body: string }

export type StoreProgramme = {
  slug: string
  name: string
  logo: string
  badge: string
  location: string
  warehouse: string
  summary: string
  heroTitle: string
  heroSubtitle: string
  about: string
  minOrderValue: number
  audience: { value: string; label: string }
  managedLabel: string
  highlights: string[]
  whyChoose: StoreFeature[]
  ordering: StoreFeature[]
  policies: StoreFeature[]
  orderProgress: StoreFeature[]
  protection: string[]
  /** Where "View store" goes for programmes that already have their own page. */
  href: string
  comingSoon?: boolean
}

export const D2H_CORE: StoreProgramme = {
  slug: "d2h-core",
  // Shown as "Core" (same as the store tabs); the slug stays for existing links.
  name: "Core",
  // Same Core mark as the store tabs (public/stores/store-core.webp).
  logo: "/stores/store-core.webp",
  badge: "Fulfilled by Direct2Hub",
  location: "Surat, Gujarat",
  warehouse: "Surat, Gujarat",
  summary:
    "A Direct2Hub-managed store offering a wide range of products with reliable fulfilment, low minimum order value, and buyer protection.",
  heroTitle: "Core",
  heroSubtitle: "Direct2Hub's own store for ready-to-ship products",
  about:
    "Core is the official store of Direct2Hub, built to make sourcing simple, reliable, and hassle-free. We offer a curated range of quality products, managed and fulfilled directly by Direct2Hub from our warehouse in Surat, Gujarat.",
  minOrderValue: 3000,
  audience: { value: "Beginner", label: "Friendly" },
  managedLabel: "Managed & Fulfilled",
  highlights: ["Direct2Hub-Managed Fulfilment", "Damage Protection"],
  whyChoose: [
    { title: "Beginner-Friendly", body: "Start sourcing easily, even if you're new to B2B buying." },
    { title: "Low Minimum Order Value", body: "Place orders from just ₹3,000." },
    { title: "Direct2Hub-Managed Fulfilment", body: "Packing, quality check, and shipping handled by us." },
    { title: "Reliable & Secure", body: "Transparent process with buyer protection." },
  ],
  ordering: [
    { title: "Minimum order value", body: "₹3,000 per order across any mix of Core products." },
    { title: "How to order", body: "Add products to your cart, choose a delivery address and place the order. The order is reviewed and confirmed before payment." },
    { title: "Payment", body: "Pay after confirmation using the payment details on your order page, then submit your payment reference (UTR)." },
    { title: "GST invoice", body: "Add your GSTIN under My Account → GST Details to receive a GST invoice." },
  ],
  policies: [
    { title: "Damage protection", body: "Report transit damage with photos within 48 hours of delivery for a replacement or refund on eligible orders." },
    { title: "Cancellations", body: "Orders can be cancelled free of charge before they are shipped." },
  ],
  orderProgress: [
    { title: "Order placed", body: "Your order reaches the Direct2Hub team for review." },
    { title: "Confirmed", body: "Stock and pricing are confirmed and payment is requested." },
    { title: "Packed & quality checked", body: "Products are packed at the Surat warehouse after a quality check." },
    { title: "Shipped", body: "Your order is handed to the courier with tracking." },
    { title: "Delivered", body: "Your order arrives. Report any damage within 48 hours." },
  ],
  protection: [
    "Damage protection on eligible orders",
    "Reliable delivery with order tracking",
  ],
  href: "/stores/d2h-core",
}

/**
 * D2H Select: the same Direct2Hub team and fulfilment as Core, for winning
 * products, hot sellers and Under ₹9–₹99 deals. Its own catalogue, cart,
 * orders (DSELECT-…) and a ₹4,000 minimum (stores.min_order_value).
 */
export const D2H_SELECT: StoreProgramme = {
  ...D2H_CORE,
  slug: "d2h-select",
  name: "Select",
  logo: "/stores/store-select.webp",
  location: "Rajkot, Gujarat",
  warehouse: "Rajkot, Gujarat",
  summary: "Trending, high-demand products at competitive wholesale prices for ecommerce sellers, resellers and shop owners.",
  heroTitle: "Select",
  heroSubtitle: "Direct2Hub's own store for trending wholesale products",
  about: "Select offers trending, high-demand products at competitive wholesale prices. Direct2Hub manages and fulfils orders directly from our warehouse in Rajkot, Gujarat.",
  minOrderValue: 4000,
  audience: { value: "Wide Range", label: "Low Wholesale Prices" },
  highlights: ["Trending Products", "Wholesale Pricing", "Direct Fulfilment"],
  whyChoose: [
    { title: "Extensive Product Range", body: "Explore products across multiple categories." },
    { title: "Trending & High-Demand Products", body: "Discover trending products for your business." },
    { title: "Competitive Wholesale Pricing", body: "Source products at competitive wholesale prices." },
    { title: "Direct2Hub-Managed Fulfilment", body: "Direct2Hub packs and ships your orders from Rajkot." },
  ],
  orderProgress: D2H_CORE.orderProgress.map((step) =>
    step.title === "Packed & quality checked"
      ? { ...step, body: "Products are packed at the Rajkot warehouse after a quality check." }
      : step,
  ),
  ordering: D2H_CORE.ordering.map((item) =>
    item.title === "Minimum order value"
      ? { title: "Minimum order value", body: "₹4,000 per order across any mix of Select products." }
      : item,
  ),
  href: "/stores/d2h-select",
}

/** Dropship: Select's products and warehouse, with Dropship's own prices in credits and no minimum order. */
export const D2H_DROPSHIP: StoreProgramme = {
  ...D2H_SELECT,
  slug: "dropshopping",
  name: "Dropship",
  logo: "/stores/store-dropship.webp",
  summary: "Products for dropshipping sellers, paid with credits, with no minimum order.",
  heroTitle: "Dropship",
  heroSubtitle: "Direct2Hub's own store for dropshipping sellers",
  about: "Dropship offers trending products for online sellers with no minimum order. You pay with credits, and Direct2Hub packs and ships each order from our warehouse in Rajkot, Gujarat.",
  minOrderValue: 0,
  audience: { value: "Dropshippers", label: "No Minimum Order" },
  highlights: ["No Minimum Order", "Pay With Credits", "Direct Fulfilment"],
  whyChoose: [
    { title: "No Minimum Order", body: "Order what your customer bought, even one product." },
    { title: "Pay With Credits", body: "Buy credits once and use them on any Dropship order." },
    { title: "Trending Products", body: "The same products as our Select store." },
    { title: "Direct2Hub-Managed Fulfilment", body: "Direct2Hub packs and ships your orders from Rajkot." },
  ],
  ordering: [
    { title: "Minimum order value", body: "None." },
    { title: "How to order", body: "Add products to your cart, choose the delivery address and place the order." },
    { title: "Payment", body: "Prices are in credits. 1 credit = ₹1. The order is paid from your credits when you place it." },
    { title: "GST invoice", body: "Add your GSTIN under My Account → GST Details to receive a GST invoice in rupees." },
  ],
  policies: [
    D2H_SELECT.policies[0],
    { title: "Cancellations", body: "Message us before the order ships. When an order is cancelled, its credits return to your balance." },
  ],
  orderProgress: D2H_SELECT.orderProgress.map((step) =>
    step.title === "Confirmed" ? { ...step, body: "Stock is confirmed. The order is already paid with your credits." } : step,
  ),
  href: "/stores/dropshopping",
}

export const STORE_PROGRAMMES: StoreProgramme[] = [D2H_CORE, D2H_SELECT, D2H_DROPSHIP]

/** What the Stores page shows of a shop. */
export type StoreCardInfo = Pick<StoreProgramme, "slug" | "name" | "logo" | "badge" | "minOrderValue" | "audience" | "highlights" | "href">

/** Package: only the card, because its home page already is its store page. */
export const PACKAGE_CARD: StoreCardInfo = {
  slug: "ecom-package",
  name: "Package",
  logo: "/stores/store-package.webp",
  badge: "Boxes, bags, tape and labels",
  minOrderValue: 0,
  audience: { value: "Your logo", label: "From 500 boxes" },
  highlights: ["GST included in every price", "Free delivery across India", "Boxes in your own size"],
  href: "/package",
}

export function getStoreProgramme(slug: string): StoreProgramme | null {
  return STORE_PROGRAMMES.find((store) => store.slug === slug) ?? null
}
