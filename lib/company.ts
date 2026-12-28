// Registered company details, shown on About, Contact and Terms. One source so
// the CIN, office address and inboxes never drift apart between pages.

export const COMPANY = {
  legalName: "DIRECT2HUB PRIVATE LIMITED",
  brand: "Direct2Hub",
  // How Direct2Hub describes itself everywhere (owner, 2026-12-09).
  tagline: "All-in-One Ecommerce Enablement Platform",
  founder: "Rithish Shetty",
  incorporated: "19 November 2026",
  cin: "U46901KA2026PTC231623",
  // The one GST number for all three shops (owner, 2026-12-28).
  gstin: "29AANCD2661G1ZF",
  office: "Shop No. 39-07 & 30-B, P.V.S. Complex, Kundapura, Udupi – 576201, Karnataka, India",
  /** Printed on Select invoices only. */
  selectWarehouse: "Elisha Warehouse, Ruda Transport Nagar, B/H Saat Hanumanji Mandir, Rajkot, Gujarat 360003",
  website: "https://direct2hub.in",
  supportEmail: "support@direct2hub.com",
  contactEmail: "contact@direct2hub.com",
  shippingPartner: "Vyoma Route",
} as const;
