import { describe, expect, it } from "vitest"
import { resellerProfit } from "@/lib/profit"
import { crc32, zipFiles } from "@/lib/zip"

describe("resellerProfit", () => {
  it("takes the price with GST, the site's fee and other costs from the selling price", () => {
    expect(resellerProfit({ buy: 30, gstRate: 18, sell: 100, feePct: 10, other: 20, pieces: 50 }))
      .toEqual({ cost: 35.4, fee: 10, perPiece: 34.6, marginPct: 35, total: 1730 })
  })

  it("shows a loss as below zero, and nothing odd without a selling price", () => {
    expect(resellerProfit({ buy: 50, gstRate: 0, sell: 40, feePct: 0, other: 0, pieces: 2 })).toMatchObject({ perPiece: -10, marginPct: -25, total: -20 })
    expect(resellerProfit({ buy: 50, gstRate: 0, sell: 0, feePct: 0, other: 0, pieces: 1 }).marginPct).toBe(0)
  })
})

describe("zipFiles", () => {
  it("has the standard checksum and every file whole", async () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926)
    const files = [{ name: "a-1.jpg", data: new Uint8Array([1, 2, 3]) }, { name: "a-2.jpg", data: new Uint8Array([4, 5]) }]
    const zip = new DataView(await zipFiles(files).arrayBuffer())
    const end = zip.byteLength - 22
    expect(zip.getUint32(end, true)).toBe(0x06054b50)
    expect(zip.getUint16(end + 10, true)).toBe(2)
    // The index starts where the end record says it does.
    expect(zip.getUint32(zip.getUint32(end + 16, true), true)).toBe(0x02014b50)
  })
})
