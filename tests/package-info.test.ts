import { describe, expect, it } from "vitest"
import { packageQuestions, packageSpecs } from "@/shops/package/specs-and-questions"

const option = (Paper: string, Pack: string) => ({ label: `${Paper} / ${Pack}`, attrs: { Paper, Pack } })
const mailer = {
  title: "6 x 5 x 3 inch mailer box",
  attributes: { Flute: "E-flute", Material: "3-ply corrugated board", Size: "6 × 5 × 3 inch" },
  packaging_details: null,
  variants: [option("White", "100 boxes"), option("White", "500 boxes"), option("Logo printed", "500 boxes")],
}
const answer = (product: Parameters<typeof packageQuestions>[0], question: RegExp) =>
  packageQuestions(product).find((q) => question.test(q.question))?.answer

describe("packageSpecs", () => {
  it("starts with the size and ends with the packs", () => {
    expect(packageSpecs(mailer)).toEqual([
      ["Size", "6 × 5 × 3 inch"], ["Material", "3-ply corrugated board"], ["Flute", "E-flute"],
      ["Packs", "100 boxes, 500 boxes"],
    ])
  })
})

describe("packageQuestions", () => {
  it("takes the smallest pack and the logo minimum from the options", () => {
    expect(answer(mailer, /smallest order/)).toContain("100 boxes")
    expect(answer(mailer, /logo/)).toContain("minimum is 500 boxes")
  })

  it("does not promise a logo on a product without that option", () => {
    const bag = { ...mailer, title: "10 x 12 inch tamper-proof courier bag (100 bags)", variants: [] }
    expect(answer(bag, /logo/)).toMatch(/^Not on this product/)
    expect(answer(bag, /smallest order/)).toContain("100 bags")
    expect(answer(bag, /waterproof/)).toMatch(/^Yes/)
    expect(answer(mailer, /waterproof/)).toBeUndefined()
  })
})
