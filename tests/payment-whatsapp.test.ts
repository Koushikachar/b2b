import { afterEach, expect, it, vi } from "vitest";
import { setOrderPaymentStatus } from "@/lib/supplier/order-actions";

const mocks = vi.hoisted(() => ({
  result: vi.fn(),
  rpc: vi.fn().mockResolvedValue({ error: null }),
  after: vi.fn(),
}));

vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({ getSupplierContext: async () => ({ companyId: "supplier" }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "staff" } } }) },
    rpc: mocks.rpc,
    from: () => ({
      select() { return this; },
      eq() { return this; },
      update() { return this; },
      maybeSingle: mocks.result,
    }),
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

async function mark(status: string, changed = true) {
  const id = "00000000-0000-4000-8000-000000000001";
  mocks.result
    .mockResolvedValueOnce({ data: { id, supplier_id: "supplier", status: "confirmed", payment_status: "claimed" } })
    .mockResolvedValueOnce({ data: changed ? { reference: "AB123", delivery: { phone: "+91 9876543210" } } : null });
  const form = new FormData();
  form.set("orderId", id);
  form.set("paymentStatus", status);
  return setOrderPaymentStatus({ ok: false, message: "" }, form);
}

it("notifies the saved customer after marking paid and keeps the in-app notice", async () => {
  vi.stubEnv("OPENWA_API_URL", "https://example.test/");
  vi.stubEnv("OPENWA_API_KEY", "test");
  vi.stubEnv("OPENWA_SESSION_ID", "orders");
  const send = vi.fn().mockResolvedValue(Response.json({ messageId: "accepted" }));
  vi.stubGlobal("fetch", send);
  expect((await mark("paid")).ok).toBe(true);
  expect(mocks.rpc).toHaveBeenCalledOnce();
  expect(mocks.after).toHaveBeenCalledOnce();
  await mocks.after.mock.calls[0][0]();
  expect(send).toHaveBeenCalledOnce();
  expect(send.mock.calls[0][0]).toBe("https://example.test/sessions/orders/messages/send-text");
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({
    chatId: "919876543210@c.us", text: expect.stringContaining("AB123"),
  });
});

it("skips pending payments and concurrent updates that changed no rows", async () => {
  expect((await mark("pending")).ok).toBe(true);
  expect((await mark("paid", false)).ok).toBe(false);
  expect(mocks.after).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
});
