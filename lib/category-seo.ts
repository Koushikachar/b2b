/**
 * Search titles for the category pages (owner, 2026-12-29: be
 * found for wholesale searches).
 * The site template adds " | Direct2Hub". A new category without an entry
 * gets "Wholesale <name> Online".
 */
const TITLES: Record<string, string> = {
  "home-essentials": "Wholesale Home Essentials Online",
  "kitchen-dining": "Wholesale Kitchen & Dining Products Online",
  "bath-accessories": "Wholesale Bathroom Accessories Online",
  "fashion-accessories": "Wholesale Fashion Accessories Online",
  "electronics-accessories": "Wholesale Electronic Accessories Online",
  "beauty-personal-care": "Wholesale Beauty & Personal Care Online",
  "toys-kids-baby": "Wholesale Toys & Baby Products Online",
  "sports-fitness": "Wholesale Sports & Fitness Accessories Online",
  "automotive-accessories": "Wholesale Car Accessories Online",
  "office-stationery": "Wholesale Office & Stationery Online",
  "tools-home-improvement": "Wholesale Tools & Home Improvement Online",
  "pet-supplies": "Wholesale Pet Supplies Online",
  "garden-outdoor": "Wholesale Garden & Outdoor Products Online",
}

export function categorySeoTitle(slug: string, name: string): string {
  return TITLES[slug] ?? `Wholesale ${name} Online`
}

/** 120–160 characters: what Google shows under the title. */
export function categorySeoDescription(name: string): string {
  return `Buy ${name} at wholesale prices for your shop or online store. Live prices, low MOQs, GST invoices and 5–7 day delivery across India.`
}
