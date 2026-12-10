import { describe, expect, it } from "vitest";
import { clipStarts } from "../scripts/lib/delivery-edit.mjs";

describe("clipStarts", () => {
  it("keeps videos of about a minute or less whole", () => {
    expect(clipStarts(5)).toEqual([]);
    expect(clipStarts(66)).toEqual([]);
  });

  it("takes six 10 s highlights spread across a long video, skipping the first 3 s", () => {
    const starts = clipStarts(568);
    expect(starts).toHaveLength(6);
    expect(starts[0]).toBe(3);
    expect(starts[5]).toBe(568 - 10 - 1);
    // Evenly spaced, no overlaps, every piece fits inside the video.
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(10);
    expect(starts[5] + 10).toBeLessThanOrEqual(568);
  });
});
