import ExcelJS from "exceljs";

export type XlsxSheet = {
  name: string;
  /** Header and column width. */
  columns: readonly (readonly [string, number])[];
  /** Text is always written as text, never as a formula. */
  rows: (string | number | Date | null | undefined)[][];
};

/** An Excel file as a download: bold, frozen headers with a filter on every sheet. */
export async function xlsxResponse(filename: string, sheets: XlsxSheet[]): Promise<Response> {
  const workbook = new ExcelJS.Workbook();
  for (const { name, columns, rows } of sheets) {
    const sheet = workbook.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = columns.map(([header, width]) => ({ header, width }));
    sheet.getRow(1).font = { bold: true };
    if (rows.length > 0) {
      sheet.addRows(rows.map((row) => row.map((cell) => cell ?? "")));
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    }
  }
  return new Response(new Uint8Array(await workbook.xlsx.writeBuffer()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
