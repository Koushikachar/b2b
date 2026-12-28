import ExcelJS from "exceljs";
import type { SupplierBillItem } from "@/lib/orders/supplier-bill";

/** SKU and quantity of every product in an order, as an Excel file. */
export async function renderOrderItemsXlsx(items: SupplierBillItem[], reference: string): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Order items", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = [
    { header: "Order no", key: "order", width: 18 },
    { header: "SKU", key: "sku", width: 44 },
    { header: "Product name", key: "name", width: 60 },
    { header: "Quantity", key: "quantity", width: 12 },
    { header: "Unit", key: "unit", width: 10 },
  ];
  sheet.getRow(1).font = { bold: true };
  for (const item of items) {
    sheet.addRow({
      order: reference,
      sku: item.variant?.seller_sku || item.product?.seller_sku || "-",
      name: item.variant_label ? `${item.title} — ${item.variant_label}` : item.title,
      quantity: Number(item.quantity),
      unit: item.unit,
    });
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
