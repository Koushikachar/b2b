import { describe, expect, it } from "vitest"
import { fetchAllRows } from "@/lib/supabase/fetch-all"

/** A table of `total` rows; the second page answers last. */
function table(total: number) {
  const asked: number[] = []
  const run = async (from: number, to: number) => {
    asked.push(from)
    await new Promise((resolve) => setTimeout(resolve, from === 10 ? 5 : 0))
    return { data: Array.from({ length: Math.max(0, Math.min(total, to + 1) - from) }, (_, i) => from + i), error: null }
  }
  return { asked, run }
}

describe("fetchAllRows", () => {
  it.each([0, 9, 10, 11, 65, 70, 71, 135])("returns all %i rows once, in order", async (total) => {
    const { run } = table(total)
    expect(await fetchAllRows("Test", run, { pageSize: 10 })).toEqual(Array.from({ length: total }, (_, i) => i))
  })

  it("asks only once for a short list", async () => {
    const { asked, run } = table(9)
    await fetchAllRows("Test", run, { pageSize: 10 })
    expect(asked).toEqual([0])
  })

  it("fails on an error in a page it needs, and above the limit", async () => {
    const { run } = table(100)
    const broken = async (from: number, to: number) =>
      from === 30 ? { data: null, error: { message: "boom" } } : run(from, to)
    await expect(fetchAllRows("Test", broken, { pageSize: 10 })).rejects.toThrow("Test query failed: boom")
    await expect(fetchAllRows("Test", run, { pageSize: 10, maxRows: 50 })).rejects.toThrow("exceeds")
  })

  it("ignores an error past the last row", async () => {
    const { run } = table(15)
    const late = async (from: number, to: number) =>
      from > 20 ? { data: null, error: { message: "out of range" } } : run(from, to)
    expect(await fetchAllRows("Test", late, { pageSize: 10 })).toHaveLength(15)
  })
})
