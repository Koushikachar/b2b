import { beforeEach, describe, expect, it, vi } from "vitest"
import { POST } from "../app/api/shop-view/route"
import { logStorefrontEvent } from "@/lib/storefront/events"

vi.mock("@/lib/storefront/events", () => ({ logStorefrontEvent: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }))
vi.mock("@/lib/auth/session", () => ({ getAuthUser: async () => null }))
vi.mock("@/shops/shared/current-shop", () => ({
  canSeeShop: async () => true,
  getShopStoreBySlug: async (slug: string) => ({ slug, id: slug + "-id" }),
}))

const open = (agent: string, site = "same-origin") =>
  POST(new Request("http://localhost/api/shop-view?shop=d2h-select", { method: "POST", headers: { "user-agent": agent, "sec-fetch-site": site } }))

const PHONE = "Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36"

describe("counting an opened page", () => {
  beforeEach(() => vi.mocked(logStorefrontEvent).mockClear())

  it("counts a person", async () => {
    expect((await open(PHONE)).status).toBe(204)
    expect(logStorefrontEvent).toHaveBeenCalledOnce()
  })

  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    PHONE.replace("Chrome/", "HeadlessChrome/"),
    PHONE + " Chrome-Lighthouse",
    "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
  ])("does not count %s", async (agent) => {
    expect((await open(agent)).status).toBe(204)
    expect(logStorefrontEvent).not.toHaveBeenCalled()
  })

  it("refuses another website", async () => {
    expect((await open(PHONE, "cross-site")).status).toBe(403)
    expect(logStorefrontEvent).not.toHaveBeenCalled()
  })
})
