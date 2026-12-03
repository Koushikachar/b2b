import { clearOtpCount, countOtp, isOtpLimited } from "@/lib/auth/otp-limit";
import { isSmsEnabled, msg91OtpRequest, smsDestination, verifyHookSignature, type SmsHookPayload } from "@/lib/auth/sms";

/**
 * Supabase Auth "Send SMS" hook (Dashboard → Authentication → Hooks): Supabase
 * generates the code for phone sign-in / phone verification and POSTs it
 * here; we deliver it through MSG91. Only Supabase can call it: the request
 * must carry a valid Standard Webhooks signature made with
 * SEND_SMS_HOOK_SECRET. Supabase allows 5 s in total, so MSG91 gets 4 s.
 */
const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });
const fail = (status: number, message: string) => json(status, { error: { http_code: status, message } });

export async function POST(request: Request) {
  if (!isSmsEnabled()) return fail(503, "SMS is not configured");

  const body = await request.text();
  const headers = Object.fromEntries(request.headers);
  if (!verifyHookSignature(body, headers, process.env.SEND_SMS_HOOK_SECRET!)) {
    return fail(401, "Invalid signature");
  }

  let payload: SmsHookPayload;
  try {
    payload = JSON.parse(body);
  } catch {
    return fail(400, "Invalid payload");
  }
  const otp = payload.sms?.otp ?? "";
  const e164 = smsDestination(payload);
  if (!e164 || !/^\d{4,8}$/.test(otp)) return fail(400, "Unsupported phone number");
  // Every SMS passes here, including ones asked of Supabase directly. Sent as
  // 200 + error body: that is how Supabase passes a hook's status on.
  if (isOtpLimited("send", e164)) return json(200, { error: { http_code: 429, message: "SMS rate limit exceeded" } });

  const { url, init } = msg91OtpRequest(e164, otp, {
    authKey: process.env.MSG91_AUTH_KEY!,
    templateId: process.env.MSG91_OTP_TEMPLATE_ID!,
  });
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(4000) });
    const result = (await res.json().catch(() => ({}))) as { type?: string; message?: string };
    if (!res.ok || result.type === "error") {
      // Never log the code; the number is masked.
      console.error(JSON.stringify({ event: "sms.msg91_failed", status: res.status, message: result.message ?? null, to: `${e164.slice(0, 5)}*****${e164.slice(-2)}` }));
      return fail(503, "Could not send the SMS");
    }
    countOtp("send", e164);
    clearOtpCount("verify", e164); // a new code gets its own tries
    return json(200, {});
  } catch (error) {
    console.error(JSON.stringify({ event: "sms.msg91_unreachable", error: (error as Error).name }));
    // Retryable: Supabase retries 503 + retry-after within its time budget.
    return json(503, { error: { http_code: 503, message: "SMS provider unreachable" } }, { "retry-after": "true" });
  }
}
