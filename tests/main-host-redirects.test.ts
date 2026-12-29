import { readdirSync } from "node:fs"
import { expect, it } from "vitest"
import nextConfig, { PRIVATE_PREFIXES } from "@/next.config"

it("sends every public storefront page on the other hosts to direct2hub.in", async () => {
  const sources = (await nextConfig.redirects!()).filter((r) => "has" in r && r.has).map((r) => r.source.split("/")[1])
  const pages = readdirSync("app/(storefront)", { withFileTypes: true }).filter((e) => e.isDirectory() && !PRIVATE_PREFIXES.includes(`/${e.name}`))
  // Google otherwise finds a second copy of the page on www.
  expect(pages.map((e) => e.name).filter((name) => !sources.includes(name))).toEqual([])
  expect(sources.filter((name) => PRIVATE_PREFIXES.includes(`/${name}`))).toEqual([])
})
