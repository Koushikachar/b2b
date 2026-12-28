import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"
import { COMPANY } from "@/lib/company"
import { renderOrderItemsXlsx } from "@/lib/orders/order-items-xlsx"
import { stockNote } from "@/lib/stock"
import { isCutSku, planStockUpdate, readStockTable, type StockProduct } from "@/lib/supplier/stock-list"

const product = (id: string, seller_sku: string, stock_qty = 0, is_out_of_stock = false): StockProduct => ({ id, seller_sku, stock_qty, is_out_of_stock })

describe("Select stock from the partner's list", () => {
  it("reads the columns of the partner's export", () => {
    const table = [["Item Name", "SKU Code", "HSN", "Current Stock"], ["7348_clip", "7348", "3926", "1,250"], ["9143_punch", "9143", "", ""], ["1_x", "1", "", "0"]]
    expect(readStockTable(table)).toEqual([{ sku: "7348_CLIP", qty: 1250 }, { sku: "1_X", qty: 0 }])
    expect(readStockTable([["Name", "Price"], ["a", "1"]])).toBeNull()
  })

  it("matches full SKUs and SKUs cut at the old 30-character limit", () => {
    const full = "7348_WALL_PLANT_CLIMBING_CLIP_SET_OF_10"
    const plan = planStockUpdate([product("a", full.slice(0, 30)), product("b", "9143_HOLE_PUNCH_MACHINE")], [{ sku: full, qty: 40 }, { sku: "9143_HOLE_PUNCH_MACHINE", qty: 500 }])
    expect(plan.changes).toEqual([{ id: "a", qty: 40 }, { id: "b", qty: 500 }])
    expect(plan.matched).toBe(2)
    expect(isCutSku(full.slice(0, 30), full)).toBe(true)
    expect(isCutSku("7348", full)).toBe(false)
  })

  it("never guesses between two items that start the same", () => {
    const cut = "A".repeat(30)
    const plan = planStockUpdate([product("a", cut)], [{ sku: `${cut}_RED`, qty: 5 }, { sku: `${cut}_BLUE`, qty: 9 }])
    expect(plan).toMatchObject({ matched: 0, changes: [], notInList: 1 })
  })

  it("marks products that left the list as out of stock, and brings them back", () => {
    const products = [product("a", "AAA", 10), product("b", "BBB", 20), product("c", "CCC", 30), product("d", "DDD", 0, true), product("e", "EEE")]
    const plan = planStockUpdate(products, [{ sku: "AAA", qty: 10 }, { sku: "BBB", qty: 7 }, { sku: "DDD", qty: 60 }])
    expect(plan.changes).toEqual([{ id: "b", qty: 7 }, { id: "d", qty: 60 }, { id: "c", qty: 0 }])
    expect(plan).toMatchObject({ soldOut: 1, partial: false, notInList: 1 })
  })

  it("marks a partner SKU whose number is not in the list as out of stock, but not our own codes or a renamed item", () => {
    const products = [product("a", "7348_CLIP"), product("b", "1792_PAD"), product("c", "D2H-9E256C680B"), product("d", "10513_SUPERMOM_CORN_CUTTER")]
    const plan = planStockUpdate(products, [{ sku: "7348_CLIP", qty: 5 }, { sku: "10513_SUPERM_CORN_CUTTER", qty: 9 }])
    expect(plan.changes).toEqual([{ id: "a", qty: 5 }, { id: "b", qty: 0 }])
    expect(plan).toMatchObject({ soldOut: 1, partial: false, notInList: 2 })
  })

  it("does not empty the shop when the file is only part of the list", () => {
    const products = [product("a", "AAA", 10), product("b", "BBB", 20), product("c", "CCC", 30)]
    expect(planStockUpdate(products, [{ sku: "AAA", qty: 5 }])).toMatchObject({ partial: true, soldOut: 0, changes: [{ id: "a", qty: 5 }] })
  })
})

describe("stockNote", () => {
  const select = { slug: "d2h-select" }
  it("shows 100+, the count, or that few are left", () => {
    expect(stockNote({ stock_qty: 101, store: select })).toEqual({ label: "100+ in stock", low: false })
    expect(stockNote({ stock_qty: 100, store: select })).toEqual({ label: "100 in stock", low: false })
    expect(stockNote({ stock_qty: 50, store: select })).toEqual({ label: "50 in stock", low: false })
    expect(stockNote({ stock_qty: 49, store: select })).toEqual({ label: "Only 49 left", low: true })
  })
  it("says nothing without a count, when sold out, or in the other shops", () => {
    expect(stockNote({ stock_qty: 0, store: select })).toBeNull()
    expect(stockNote({ stock_qty: 80, store: select, is_out_of_stock: true })).toBeNull()
    expect(stockNote({ stock_qty: 100, store: { slug: "ecom-package" } })).toBeNull()
  })
})

it("exports an order's SKUs and quantities as Excel", async () => {
  const bytes = await renderOrderItemsXlsx(
    [{ title: "Clip", variant_label: null, unit: "pc", quantity: 12, product: { seller_sku: "7348_CLIP" }, variant: null }],
    "DSELECT-1",
  )
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(bytes as unknown as ArrayBuffer)
  expect((book.worksheets[0].getRow(2).values as unknown[]).slice(1)).toEqual(["DSELECT-1", "7348_CLIP", "Clip", 12, "pc"])
})

it("has a GST number whose check character is right", () => {
  const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  const sum = [...COMPANY.gstin.slice(0, 14)].reduce((total, char, i) => {
    const value = digits.indexOf(char) * (i % 2 === 0 ? 1 : 2)
    return total + Math.floor(value / 36) + (value % 36)
  }, 0)
  expect(COMPANY.gstin).toHaveLength(15)
  expect(COMPANY.gstin[14]).toBe(digits[(36 - (sum % 36)) % 36])
})
