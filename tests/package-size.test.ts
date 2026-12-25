import { describe, expect, it } from "vitest"
import { boxesThatFit, boxSize, lowestPiecePrice, packRupees, packText, piecePrice, priceWithGst, sortPackGroups, spareRoom, closestProducts } from "@/shops/package/sizes-and-prices"

const box = (size: string) => ({ title: `${size} inch mailer box` })

describe("boxSize", () => {
  it("reads the size at the start of a box title", () => {
    expect(boxSize("4.25 x 3 x 10 inch folding box")).toEqual([4.25, 3, 10])
    expect(boxSize("12 x 10 x 3 inch mailer box (100 boxes)")).toEqual([12, 10, 3])
  })

  it("skips bags, sheets and boxes with sizes to choose", () => {
    expect(boxSize("15 x 19 inch tamper-proof courier bag (100 bags)")).toBeNull()
    expect(boxSize("Sample shipping box")).toBeNull()
  })
})

describe("boxesThatFit", () => {
  it("leaves half an inch on every side and lists the smallest first", () => {
    const boxes = [box("12 x 10 x 6"), box("9 x 6 x 3"), box("8 x 5 x 3"), box("7 x 5 x 3")]
    expect(boxesThatFit(boxes, [8, 5, 2])).toEqual({ padded: [boxes[1], boxes[0]], snug: [boxes[2]] })
  })

  it("lets the item be turned round", () => {
    const tall = box("3 x 3 x 11")
    expect(boxesThatFit([tall], [10, 2, 2]).padded).toEqual([tall])
  })
})

describe("spareRoom", () => {
  it("compares the sides by length, however the item is turned", () => {
    expect(spareRoom([12, 8, 5], [7, 4.5, 11])).toEqual([1, 1, 0.5])
    expect(spareRoom([12, 10, 6], [27.94 / 2.54, 7, 4.5])).toEqual([1, 3, 1.5])
  })
})

describe("Package prices with GST", () => {
  it("equal the partner's own prices to the paisa", () => {
    expect(priceWithGst(1891.94, 5)).toBe(1986.54)
    expect(priceWithGst(334.21, 18)).toBe(394.37)
    expect(piecePrice("White / 100 boxes", priceWithGst(1891.94, 5))).toEqual({ price: 19.87, unit: "box" })
  })

  it("are written with two decimals, or none for whole rupees", () => {
    expect([packRupees(3322.2), packRupees(350)]).toEqual(["₹3,322.20", "₹350"])
  })

  it("names the pack and puts it after the paper", () => {
    expect(packText("Logo printed / 500 boxes")).toBe("500 boxes")
    expect(sortPackGroups([{ name: "Pack" }, { name: "Paper" }]).map((g) => g.name)).toEqual(["Paper", "Pack"])
  })
})

describe("price per piece", () => {
  it("divides the pack price by the pieces in the pack", () => {
    expect(piecePrice("White / 100 boxes", 667.24)).toEqual({ price: 6.67, unit: "box" })
    expect(piecePrice("Tube of 6 rolls", 300)).toEqual({ price: 50, unit: "roll" })
  })

  it("gives none for one piece, weights and sizes", () => {
    for (const label of ["1 roll", "Black / 250 g", "White / 4 x 4 x 2 inch"]) expect(piecePrice(label, 100)).toBeNull()
  })

  it("takes the lowest over the packs, or the pack named in the title", () => {
    const packs = [{ label: "100 boxes", price: 700 }, { label: "5000 boxes", price: 14000 }]
    expect(lowestPiecePrice("Box", 700, packs)).toEqual({ price: 2.8, unit: "box" })
    expect(lowestPiecePrice("10 x 12 inch courier bag (100 bags)", 250, [])).toEqual({ price: 2.5, unit: "bag" })
    // The options are only colours; the pack is in the title.
    expect(lowestPiecePrice("12 x 10 x 3 inch mailer box (100 boxes)", 3333.5, [{ label: "White", price: 3333.5 }, { label: "Brown", price: 3400 }])).toEqual({ price: 33.34, unit: "box" })
    expect(lowestPiecePrice("Tape", 60, [{ label: "1 roll", price: 60 }, { label: "Tube of 6 rolls", price: 300 }])).toBeNull()
  })
})

describe("closestProducts", () => {
  const titles = (title: string, others: string[]) => closestProducts(title, others.map((t) => ({ title: t }))).map((p) => p.title)

  it("puts the same kind first, the nearest size on top", () => {
    expect(titles("7 x 4 x 2 inch mailer box", ["2 inch x 100 metres clear packing tape", "12 x 10 x 4 inch mailer box", "9 x 3 x 2 inch mailer box", "7 x 4 x 2 inch shipping box", "7 x 5 x 2 inch mailer box (100 boxes)"]))
      .toEqual(["7 x 5 x 2 inch mailer box (100 boxes)", "9 x 3 x 2 inch mailer box", "12 x 10 x 4 inch mailer box", "2 inch x 100 metres clear packing tape", "7 x 4 x 2 inch shipping box"])
  })

  it("keeps products chosen by colour together", () => {
    expect(titles("Rose petal pink mailer box", ["7 x 4 x 2 inch mailer box", "Sunset orange mailer box"])).toEqual(["Sunset orange mailer box", "7 x 4 x 2 inch mailer box"])
  })
})
