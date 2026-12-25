import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { renderSupplierBillPdf, skuLines, supplierBillFileName, supplierBillRows } from "../lib/orders/supplier-bill";
import { SELECT_LOGO_PNG_BASE64 } from "../lib/orders/select-logo";

const item = { title: "Mango cutter", variant_label: null, unit: "pcs", quantity: 15, product: { seller_sku: "D2H-1" }, variant: null };

describe("supplier bill", () => {
  it("lists name, SKU and quantity, with the bought option's own SKU", () => {
    expect(
      supplierBillRows([
        item,
        { ...item, variant_label: "Red", variant: { seller_sku: "D2H-1-RED" } },
        { ...item, product: null },
      ]),
    ).toEqual([
      { name: "Mango cutter", sku: "D2H-1", quantity: "15 pcs" },
      { name: "Mango cutter — Red", sku: "D2H-1-RED", quantity: "15 pcs" },
      { name: "Mango cutter", sku: "-", quantity: "15 pcs" },
    ]);
  });

  it("names the file after the order", () => {
    expect(supplierBillFileName('DSELECT-100001"\r\n')).toBe("supplier-bill-DSELECT-100001.pdf");
  });

  it("prints a long SKU in full", async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    for (const sku of ["16171_KITCHEN_WATER_FAUCET_SPRAYER_1PC", "X".repeat(90), "6981"]) {
      const lines = skuLines(sku, font, 10, 120);
      expect(lines.join("")).toBe(sku);
      expect(lines.every((line) => line && font.widthOfTextAtSize(line, 10) <= 120)).toBe(true);
    }
  });

  it("runs a long order over more pages", async () => {
    const rows = supplierBillRows(Array.from({ length: 60 }, () => ({ ...item, title: "Long product name ₹ हिन्दी ".repeat(5) })));
    const pdf = await renderSupplierBillPdf(
      rows,
      { reference: "DSELECT-100001", createdAt: "2026-12-25T10:00:00Z", storeName: "Direct2Hub Select" },
      Buffer.from(SELECT_LOGO_PNG_BASE64, "base64"),
    );
    expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(1);
  });
});
