import { describe, expect, it, vi } from "vitest"
import { listingText } from "@/shops/dropship/new-to-list"

vi.mock("@/lib/storefront-cache", () => ({ getCachedHomeProducts: vi.fn(), getCachedProduct: vi.fn() }))
vi.mock("@/components/storefront/card-add-button", () => ({ CardAddButton: () => null }))

describe("the text a Dropship seller copies", () => {
  it("keeps paragraphs and list items on their own lines, without HTML", () => {
    expect(listingText("Steel Bottle", "<p>Keeps <b>cold</b> &amp; hot.</p><ul><li>750 ml</li><li>Leak proof</li></ul>")).toBe(
      "Steel Bottle\n\nKeeps cold & hot.\n750 ml\nLeak proof",
    )
  })

  it("is only the title when there is no description", () => {
    expect(listingText("Steel Bottle", null)).toBe("Steel Bottle")
    expect(listingText("Steel Bottle", "<p> </p>")).toBe("Steel Bottle")
  })
})
