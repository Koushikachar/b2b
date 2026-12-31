import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"
import { BUYER_QUESTIONS, nextQuestion, validAnswer } from "@/lib/buyer/questions"
import { xlsxResponse } from "@/lib/xlsx"

describe("short questions for customers", () => {
  it("asks each question once, in order", () => {
    const asked: string[] = []
    for (let question = nextQuestion(asked); question; question = nextQuestion(asked)) asked.push(question.key)
    expect(asked).toEqual(BUYER_QUESTIONS.map((question) => question.key))
    expect(nextQuestion(["sells_on"])?.key).toBe("state")
  })

  it("accepts only the question's own choices", () => {
    expect(validAnswer("state", ["Karnataka"])).toEqual(["Karnataka"])
    expect(validAnswer("state", ["Karnataka", "Goa"])).toBeNull()
    expect(validAnswer("sells_on", ["Meesho", "Amazon", "Meesho"])).toEqual(["Amazon", "Meesho"])
    expect(validAnswer("sells_on", ["Amazon", "<b>x</b>"])).toBeNull()
    expect(validAnswer("sells_on", [])).toBeNull()
    expect(validAnswer("nope", ["Amazon"])).toBeNull()
  })
})

describe("Excel downloads", () => {
  it("writes every sheet and keeps text that looks like a formula as text", async () => {
    const response = await xlsxResponse("orders", [
      { name: "Orders", columns: [["Customer", 20], ["Total", 10]], rows: [["=HYPERLINK(\"http://x\")", 12.5], [null, 3]] },
      { name: "Empty", columns: [["Nothing", 10]], rows: [] },
    ])
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="orders.xlsx"')
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(await response.arrayBuffer())
    expect(book.worksheets.map((sheet) => sheet.name)).toEqual(["Orders", "Empty"])
    const sheet = book.getWorksheet("Orders")!
    expect(sheet.getCell("A1").value).toBe("Customer")
    expect(sheet.getCell("A2").type).toBe(ExcelJS.ValueType.String)
    expect(sheet.getCell("B2").value).toBe(12.5)
  })
})
