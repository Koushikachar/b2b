// Supplier bill for a D2H Select order: what to supply, by name, SKU and
// quantity. No prices and no buyer details, because it is handed to the
// product's supplier. Same look as the invoice (lib/orders/invoice.ts).

import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { BRAND, INK, LINE, M, MUTED, PAGE, pdfSafe, wrap } from "@/lib/orders/invoice";

export type SupplierBillItem = {
  title: string;
  variant_label: string | null;
  unit: string;
  quantity: number;
  product: { seller_sku: string | null } | null;
  variant: { seller_sku: string | null } | null;
};

export type SupplierBillRow = { name: string; sku: string; quantity: string };

/** The bought option's own SKU, else the product's. */
export function supplierBillRows(items: SupplierBillItem[]): SupplierBillRow[] {
  return items.map((item) => ({
    name: item.variant_label ? `${item.title} — ${item.variant_label}` : item.title,
    sku: item.variant?.seller_sku || item.product?.seller_sku || "-",
    quantity: `${item.quantity} ${item.unit}`,
  }));
}

/** A SKU is never shortened: it breaks after "_" or "-", or mid-word when one part is too long. */
export function skuLines(sku: string, font: PDFFont, size: number, width: number): string[] {
  const fits = (s: string) => font.widthOfTextAtSize(s, size) <= width;
  const lines = [""];
  for (const part of pdfSafe(sku).split(/(?<=[_\- ])/)) {
    if (!fits(lines[lines.length - 1] + part) && lines[lines.length - 1]) lines.push("");
    for (const char of part) {
      if (!fits(lines[lines.length - 1] + char)) lines.push("");
      lines[lines.length - 1] += char;
    }
  }
  return lines;
}

/** Download name; only header-safe characters survive. */
export function supplierBillFileName(reference: string): string {
  return `supplier-bill-${reference.replace(/[^A-Za-z0-9-]/g, "")}.pdf`;
}

export async function renderSupplierBillPdf(
  rows: SupplierBillRow[],
  header: { reference: string; createdAt: string; storeName: string },
  logo: Uint8Array,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Supplier bill ${pdfSafe(header.reference)}`);
  doc.setAuthor("Direct2Hub");
  doc.setCreator("Direct2Hub");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const image = await doc.embedPng(logo);

  const [W, H] = PAGE;
  const right = W - M;
  let page: PDFPage = doc.addPage(PAGE);
  let y = H - M;

  const text = (s: string, x: number, size = 10, f = font, color = INK) =>
    page.drawText(pdfSafe(s), { x, y, size, font: f, color });
  const textRight = (s: string, size = 10, f = font, color = INK) =>
    text(s, right - f.widthOfTextAtSize(pdfSafe(s), size), size, f, color);
  const rule = (color = LINE) =>
    page.drawLine({ start: { x: M, y }, end: { x: right, y }, thickness: 0.8, color });

  // Header: brand on the left, order number and date on the right.
  const logoBox = image.scaleToFit(56, 48);
  page.drawImage(image, { x: M, y: y - 48 + (48 - logoBox.height) / 2, ...logoBox });
  const brandX = M + logoBox.width + 12;
  y -= 18;
  text("Direct2Hub", brandX, 18, bold, BRAND);
  textRight("SUPPLIER BILL", 20, bold);
  y -= 16;
  text(header.storeName, brandX, 10, font, MUTED);
  textRight(`Order no: ${header.reference}`);
  y -= 14;
  const date = new Date(header.createdAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  textRight(`Date: ${date}`);
  y -= 16;
  rule(INK);

  const col = { name: M + 26, sku: M + 290, qty: M + 460 };
  const tableHeader = () => {
    y -= 24;
    text("No.", M, 9, bold, MUTED);
    text("Product name", col.name, 9, bold, MUTED);
    text("SKU", col.sku, 9, bold, MUTED);
    textRight("Quantity", 9, bold, MUTED);
    y -= 7;
    rule();
  };
  tableHeader();
  rows.forEach((row, index) => {
    // The full name, on as many lines as it takes: it says what to pack.
    const name = wrap(row.name, font, 10, col.sku - col.name - 12);
    const sku = skuLines(row.sku, font, 10, col.qty - col.sku - 8);
    const height = Math.max(name.length, sku.length);
    if (y - 16 - height * 13 < M + 20) {
      page = doc.addPage(PAGE);
      y = H - M;
      tableHeader();
    }
    y -= 16;
    text(String(index + 1), M, 10, font, MUTED);
    textRight(row.quantity, 10, bold);
    for (let i = 0; i < height; i++) {
      if (i > 0) y -= 13;
      if (name[i]) text(name[i], col.name);
      if (sku[i]) text(sku[i], col.sku);
    }
    y -= 7;
    rule();
  });

  if (y < M + 40) {
    page = doc.addPage(PAGE);
    y = H - M;
  }
  y -= 18;
  text(`Total products: ${rows.length}`, M, 11, bold);

  return doc.save();
}
