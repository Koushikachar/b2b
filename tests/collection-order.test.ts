import { describe, expect, it } from "vitest"
import { listingPage, listingTitle, listingPath } from "@/lib/listing-page"
import { allRows, productSearchFilter, productLabel } from "@/lib/supplier/arrange-products"
import { categoryRankColumn } from "@/lib/category-order"
import { resolveProductMetaDescription } from "@/lib/product-meta"

describe("storefront collections", () => {
  it("keeps the first page bare and gives later pages their own title and URL", () => {
    for (const value of [undefined, ["2"], "-1", "2x", "0", "1.5", "9999999999999"]) {
      expect(listingPath("/select/winning", listingPage(value))).toBe("/select/winning")
    }
    expect(listingPath("/category/kitchen", listingPage("2"))).toBe("/category/kitchen?page=2")
    expect(listingTitle("Kitchen", 2)).toBe("Kitchen - Page 2")
  })

  it("loads all rows, including those past the first two dashboard batches", async () => {
    const rows = Array.from({ length: 1031 }, (_, i) => i)
    expect(await allRows(async (from, to) => ({ data: rows.slice(from, to + 1), error: null }))).toEqual(rows)
    await expect(allRows(async () => ({ data: null, error: { code: "42501" } }))).rejects.toMatchObject({ code: "42501" })
  })

  it("quotes SKU search punctuation and shows the SKU in results", () => {
    const term = 'ABC,123("key")'
    const value = JSON.stringify("%" + term + "%")
    expect(productSearchFilter(term)).toBe("title.ilike." + value + ",seller_sku.ilike." + value)
    expect(productLabel({ title: "Bag", seller_sku: "ABC" })).toBe("ABC - Bag")
    expect(categoryRankColumn("a231-458c")).toBe("category_ranks->ca231458c")
  })

  it("uses product facts for generic copy and repairs joined HTML blocks", () => {
    const base = { title: "Bag", seo_title: null, seo_description: null, moq: 10, unit: "pcs" }
    expect(resolveProductMetaDescription({ ...base, description: "Bag from our Travel range. Practical, durable and great value" })).toBe("Bag. Minimum order: 10 pcs")
    expect(resolveProductMetaDescription({ ...base, moq: 1, description: "Bag from our Travel range. Practical, durable and great value" })).toBe("Bag. Minimum order: 1 piece")
    expect(resolveProductMetaDescription({ ...base, description: "<p>Travel</p><p>Bag</p>", seo_description: "TravelBag" })).toBe("Travel Bag")
  })
})
