import { describe, expect, it } from "vitest"
import { customBoxProblem, customBoxText, inInches, type CustomBox } from "@/shops/package/custom-box"

const box: CustomBox = { sides: ["10", "8", "4"], unit: "inch", quantity: "1500", ply: "5-ply", colour: "White", printed: "Yes", style: "mailer", pincode: "576201" }

describe("custom box request", () => {
  it("writes every choice into the message", () => {
    expect(customBoxProblem(box)).toBeNull()
    expect(customBoxText(box)).toBe("a custom Mailer box, 10 x 8 x 4 inch, 1,500 boxes, 5-ply, white, printed with my logo, delivery to 576201")
  })

  it("asks for what is missing before it can be sent", () => {
    expect(customBoxProblem({ ...box, sides: ["10", "", "4"] })).toMatch(/three sides/)
    expect(customBoxProblem({ ...box, quantity: "99" })).toMatch(/at least 100/)
    expect(customBoxProblem({ ...box, pincode: "0123" })).toMatch(/pincode/)
    expect(customBoxProblem({ ...box, pincode: "" })).toBeNull()
  })

  it("converts to inches for the ready-box search", () => {
    expect([inInches(10, "inch"), inInches(25.4, "cm"), inInches(254, "mm")]).toEqual([10, 10, 10])
  })
})
