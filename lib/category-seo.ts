/**
 * Search titles for the category pages (owner's SEO brief, 2026-11-28).
 * The site template adds " | Direct2Hub". A new category without an entry
 * gets "<name> for Online Sellers".
 */
const TITLES: Record<string, string> = {
  "home-essentials": "Home Essentials for Online Sellers",
  "kitchen-dining": "Kitchen & Dining Products for Online Sellers",
  "bath-accessories": "Bathroom Accessories for Online Sellers",
  "fashion-accessories": "Fashion Accessories for Online Sellers",
  "electronics-accessories": "Electronic Accessories for Online Sellers",
  "beauty-personal-care": "Beauty & Personal Care Products to Sell Online",
  "toys-kids-baby": "Toys & Baby Products for Online Sellers",
  "sports-fitness": "Sports & Fitness Accessories for Online Sellers",
  "automotive-accessories": "Automotive Accessories for Online Sellers",
  "office-stationery": "Office & Stationery Products for Online Sellers",
  "tools-home-improvement": "Tools & Home Improvement for Online Sellers",
  "pet-supplies": "Pet Supplies for Online Sellers",
  "garden-outdoor": "Garden & Outdoor Products for Online Sellers",
}

export function categorySeoTitle(slug: string, name: string): string {
  return TITLES[slug] ?? `${name} for Online Sellers`
}

/** 120–160 characters: what Google shows under the title. */
export function categorySeoDescription(name: string): string {
  return `Source ${name} on Direct2Hub for your shop or online store. Live prices, low MOQs, GST invoices and 5–7 day delivery across India.`
}
