import { describe, expect, it } from "vitest";
import {
  buildTrendSeries,
  paidProductsValue,
  parseDashboardRange,
  rangeDayCount,
  rangeLabel,
  resolvePreviousBounds,
  resolveRangeBounds,
} from "../lib/supplier/analytics";
import { changePct } from "../lib/supplier/sales-analytics";
import { buildTrafficSeries } from "../lib/supplier/traffic-analytics";
import { buildUnitsSeries } from "../lib/supplier/product-analytics";
import { classifyDevice, classifyTrafficSource } from "../lib/storefront/session-cookie";
import { formatRupees } from "../lib/format";

const NOW = new Date("2026-10-13T12:00:00Z");

describe("parseDashboardRange", () => {
  it("accepts known presets and falls back to 30d", () => {
    expect(parseDashboardRange("today")).toBe("today");
    expect(parseDashboardRange("lifetime")).toBe("lifetime");
    expect(parseDashboardRange("bogus")).toBe("30d");
    expect(parseDashboardRange(undefined)).toBe("30d");
  });
});

describe("chosen dates", () => {
  const september = parseDashboardRange("2026-09-01..2026-09-30");

  it("includes both days in India time", () => {
    const { from, to } = resolveRangeBounds(september, NOW);
    expect([from?.toISOString(), to.toISOString()]).toEqual(["2026-08-31T18:30:00.000Z", "2026-09-30T18:30:00.000Z"]);
    expect(rangeDayCount(september)).toBe(30);
    expect(rangeLabel(september)).toMatch(/^1 Sept? 2026 – 30 Sept? 2026$/);
    expect(resolvePreviousBounds(september, NOW)?.from?.toISOString()).toBe("2026-08-01T18:30:00.000Z");
  });

  it("stops at this moment when the last day is today or later", () => {
    expect(resolveRangeBounds("2026-10-13..2026-10-20", NOW).to).toBe(NOW);
    expect(rangeLabel("2026-10-13..2026-10-13")).toBe("13 Oct 2026");
  });

  it("refuses dates that are not real or not in order", () => {
    for (const bad of ["2026-02-31..2026-03-01", "2026-09-30..2026-09-01", "2026-13-01..2026-13-02", "x..y", "2026-09-01"]) {
      expect(parseDashboardRange(bad)).toBe("30d");
    }
  });
});

describe("resolveRangeBounds", () => {
  it("resolves today to the IST day start", () => {
    const { from, to } = resolveRangeBounds("today", NOW);
    expect(from?.toISOString()).toBe("2026-10-12T18:30:00.000Z");
    expect(to).toBe(NOW);
  });

  it("resolves yesterday to the previous IST day", () => {
    const { from, to } = resolveRangeBounds("yesterday", NOW);
    expect(from?.toISOString()).toBe("2026-10-11T18:30:00.000Z");
    expect(to.toISOString()).toBe("2026-10-12T18:30:00.000Z");
  });

  it("resolves day-aligned windows and lifetime", () => {
    expect(resolveRangeBounds("7d", NOW).from?.toISOString()).toBe("2026-10-06T18:30:00.000Z");
    expect(resolveRangeBounds("1y", NOW).from?.toISOString()).toBe("2025-10-13T18:30:00.000Z");
    expect(resolveRangeBounds("lifetime", NOW).from).toBeNull();
  });

  it("compares today with the same elapsed slice of yesterday", () => {
    const previous = resolvePreviousBounds("today", NOW);
    expect(previous?.from?.toISOString()).toBe("2026-10-11T18:30:00.000Z");
    expect(previous?.to.toISOString()).toBe("2026-10-12T12:00:00.000Z");
  });

  it("compares whole-day ranges with the preceding equal period", () => {
    const previous = resolvePreviousBounds("7d", NOW);
    expect(previous?.from?.toISOString()).toBe("2026-09-29T18:30:00.000Z");
    expect(previous?.to.toISOString()).toBe("2026-10-06T18:30:00.000Z");
    expect(resolvePreviousBounds("lifetime", NOW)).toBeNull();
  });
});

describe("buildTrendSeries", () => {
  it("emits continuous daily buckets including empty ones", () => {
    const from = new Date("2026-10-10T00:00:00Z");
    const to = new Date("2026-10-12T12:00:00Z");
    const points = buildTrendSeries({
      orders: [{ created_at: "2026-10-11T10:00:00Z", subtotal: 5000 }],
      events: [],
      from,
      to,
    });
    expect(points.map((p) => p.label)).toEqual(["10 Oct", "11 Oct", "12 Oct"]);
    expect(points[1]?.sales).toBe(5000);
    expect(points[1]?.orders).toBe(1);
    expect(points[0]?.sales).toBe(0);
  });

  it("uses hourly buckets for short windows", () => {
    const points = buildTrendSeries({
      orders: [{ created_at: "2026-10-13T10:30:00Z", subtotal: 2500 }],
      events: [],
      from: new Date("2026-10-13T00:00:00Z"),
      to: NOW,
    });
    expect(points.length).toBeGreaterThan(0);
    expect(points[0]?.label).toMatch(/(AM|PM)$/);
  });

  it("computes sessions and conversion per bucket", () => {
    const from = new Date("2026-10-09T18:30:00Z");
    const to = new Date("2026-10-10T18:29:59Z");
    const points = buildTrendSeries({
      orders: [],
      events: [
        { created_at: "2026-10-10T03:35:00Z", session_id: "a", event: "view" },
        { created_at: "2026-10-10T04:20:00Z", session_id: "a", event: "order" },
      ],
      from,
      to,
    });
    const morning = points.find((p) => p.label === "9 AM");
    expect(morning?.sessions).toBe(1);
    expect(morning?.conversion).toBe(100);
  });

  it("starts lifetime windows at the earliest row", () => {
    const points = buildTrendSeries({
      orders: [{ created_at: "2026-03-15T10:00:00Z", subtotal: 1000 }],
      events: [],
      from: null,
      to: NOW,
    });
    expect(points.length).toBeGreaterThan(0);
    expect(points[0]?.label).toBe("Mar 26");
  });
});

describe("formatRupees", () => {
  it("uses Indian digit grouping", () => {
    expect(formatRupees(1157449)).toBe("₹11,57,449");
    expect(formatRupees(2500)).toBe("₹2,500");
  });
});

describe("changePct", () => {
  it("computes rounded change and null when previous is zero", () => {
    expect(changePct(110, 100)).toBe(10);
    expect(changePct(90, 100)).toBe(-10);
    expect(changePct(0, 0)).toBeNull();
    expect(changePct(50, 0)).toBeNull();
  });
});

describe("classifyTrafficSource", () => {
  it("buckets referrers coarsely", () => {
    expect(classifyTrafficSource("")).toBe("direct");
    expect(classifyTrafficSource("not a url")).toBe("direct");
    expect(classifyTrafficSource("https://www.google.com/search?q=x")).toBe("search");
    expect(classifyTrafficSource("https://instagram.com/p/1")).toBe("social");
    expect(classifyTrafficSource("https://example-blog.com/post")).toBe("referral");
  });
});

describe("classifyDevice", () => {
  it("buckets user agents coarsely, tablets first", () => {
    expect(classifyDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("desktop");
    expect(classifyDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148")).toBe("mobile");
    expect(classifyDevice("Mozilla/5.0 (Linux; Android 13; Pixel 7) Mobile Safari/537.36")).toBe("mobile");
    expect(classifyDevice("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Mobile/15E148")).toBe("tablet");
    expect(classifyDevice("")).toBe("desktop");
  });
});

describe("buildTrafficSeries", () => {
  it("counts views and distinct visitors per bucket, continuously", () => {
    const points = buildTrafficSeries({
      views: [
        { created_at: "2026-10-10T03:35:00Z", session_id: "a" },
        { created_at: "2026-10-10T04:20:00Z", session_id: "a" },
        { created_at: "2026-10-10T04:25:00Z", session_id: "b" },
      ],
      from: new Date("2026-10-09T18:30:00Z"),
      to: new Date("2026-10-10T18:29:59Z"),
    });
    const morning = points.find((p) => p.label === "9 AM");
    expect(morning?.views).toBe(3);
    expect(morning?.visitors).toBe(2);
    expect(points.length).toBe(24);
  });
});

describe("buildUnitsSeries", () => {
  it("sums quantities per bucket, continuously", () => {
    const points = buildUnitsSeries({
      rows: [
        { created_at: "2026-10-10T09:05:00Z", quantity: 4 },
        { created_at: "2026-10-10T09:40:00Z", quantity: 6 },
        { created_at: "2026-10-12T10:10:00Z", quantity: 2 },
      ],
      from: new Date("2026-10-10T00:00:00Z"),
      to: new Date("2026-10-12T12:00:00Z"),
    });
    expect(points.map((p) => p.label)).toEqual(["10 Oct", "11 Oct", "12 Oct"]);
    expect(points[0]?.units).toBe(10);
    expect(points[1]?.units).toBe(0);
    expect(points[2]?.units).toBe(2);
  });
});

describe("paidProductsValue (dashboard Total sales)", () => {
  it("counts the order's products price when there is no quotation", () => {
    expect(paidProductsValue({ subtotal: 1200, quotations: [] })).toBe(1200);
  });

  it("uses the accepted quotation's products subtotal, never its GST/delivery total", () => {
    const quotations = [
      { status: "accepted", version: 1, total: 1500, subtotal: 1100 },
      { status: "accepted", version: 2, total: 1400, subtotal: 1000 },
      { status: "sent", version: 3, total: 900, subtotal: 800 },
    ];
    expect(paidProductsValue({ subtotal: 1200, quotations })).toBe(1000);
  });
});
