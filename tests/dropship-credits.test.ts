import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { rpc, purchase } = vi.hoisted(() => ({ rpc: vi.fn(), purchase: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: purchase }) }) }),
  }),
}));

import { POST } from "@/app/api/payments/razorpay/route";
import { formatMoney } from "@/lib/format";
import { isRechargeAmount } from "@/shops/dropship/packs";
import { settleCreditPayment, signatureMatches } from "@/lib/payments/razorpay";

const payment = { id: "pay_1", order_id: "order_1", amount: 100000, currency: "INR", status: "captured" };
const answers = (...list: object[]) => {
  const fetchMock = vi.fn();
  for (const body of list) fetchMock.mockResolvedValueOnce(Response.json(body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

beforeEach(() => {
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "hook");
  rpc.mockReset().mockResolvedValue({ error: null });
  purchase.mockReset().mockResolvedValue({ data: { status: "created" }, error: null });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("shows Dropship prices in credits and never in rupees", () => {
  expect(formatMoney(1234.5, true)).toBe("1,234.5 credits");
  expect(formatMoney(1, true)).toBe("1 credit");
  expect(formatMoney(1234.5, false)).toBe("₹1,234.5");
});

it("recharges whole amounts from 500 to 10,000 only", () => {
  expect([500, 750, 10000].every(isRechargeAmount)).toBe(true);
  expect([0, -500, 499, 500.5, 10001, NaN, Infinity, "500", null].some(isRechargeAmount)).toBe(false);
});

it("accepts only Razorpay's own signature", () => {
  const good = createHmac("sha256", "secret").update("order_1|pay_1").digest("hex");
  expect(signatureMatches("order_1|pay_1", good, "secret")).toBe(true);
  expect(signatureMatches("order_1|pay_2", good, "secret")).toBe(false);
  expect(signatureMatches("order_1|pay_1", "", "secret")).toBe(false);
  // Without a configured secret nothing is ever valid.
  expect(signatureMatches("order_1|pay_1", good, undefined)).toBe(false);
});

it("adds the amount Razorpay received, in rupees", async () => {
  answers(payment);
  expect(await settleCreditPayment("order_1", "pay_1")).toBe(true);
  expect(rpc).toHaveBeenCalledWith("complete_credit_purchase", { p_order: "order_1", p_payment: "pay_1", p_amount: 1000 });
});

it("captures an authorized payment first", async () => {
  const fetchMock = answers({ ...payment, status: "authorized" }, payment);
  expect(await settleCreditPayment("order_1", "pay_1")).toBe(true);
  expect(fetchMock.mock.calls[1][0]).toBe("https://api.razorpay.com/v1/payments/pay_1/capture");
});

it("adds nothing for a failed payment or one of another order", async () => {
  answers({ ...payment, status: "failed" }, { ...payment, order_id: "order_2" });
  expect(await settleCreditPayment("order_1", "pay_1")).toBe(false);
  expect(await settleCreditPayment("order_1", "pay_1")).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
});

it("lets only signed webhooks in, and ignores payments that are not credit packs", async () => {
  const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: payment } } });
  const send = (signature: string) =>
    POST(new Request("https://direct2hub.in/api/payments/razorpay", { method: "POST", body, headers: { "x-razorpay-signature": signature } }));
  const signed = createHmac("sha256", "hook").update(body).digest("hex");

  expect((await send("wrong")).status).toBe(401);
  expect(rpc).not.toHaveBeenCalled();

  answers(payment);
  expect((await send(signed)).status).toBe(200);
  expect(rpc).toHaveBeenCalledTimes(1);

  purchase.mockResolvedValue({ data: null, error: null });
  expect((await send(signed)).status).toBe(200);
  expect(rpc).toHaveBeenCalledTimes(1);

  // An error answer makes Razorpay send it again.
  purchase.mockResolvedValue({ data: null, error: { code: "08006" } });
  expect((await send(signed)).status).toBe(500);
});
