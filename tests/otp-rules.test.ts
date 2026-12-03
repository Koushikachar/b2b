import { beforeEach, describe, expect, it } from "vitest";
import { smsDestination } from "../lib/auth/sms";
import { clearOtpCount, countOtp, isOtpLimited, OTP_LIMITS, resetOtpLimits } from "../lib/auth/otp-limit";

describe("smsDestination (which number gets the code)", () => {
  it("uses sms.phone when an email account adds a number (user.phone is empty)", () => {
    expect(smsDestination({ user: { phone: "", new_phone: "919876543210" }, sms: { phone: "919876543210" } })).toBe("+919876543210");
  });

  it("texts the NEW number, never the old one, when a number is changed", () => {
    expect(smsDestination({ user: { phone: "919000000001", new_phone: "919876543210" }, sms: { phone: "919876543210" } })).toBe("+919876543210");
  });

  it("texts the login number even when an unfinished change is pending", () => {
    expect(smsDestination({ user: { phone: "919000000001", new_phone: "919876543210" }, sms: { phone: "919000000001" } })).toBe("+919000000001");
  });

  it("without sms.phone: takes the only number, and refuses to guess between two", () => {
    expect(smsDestination({ user: { phone: "919000000001" }, sms: {} })).toBe("+919000000001");
    expect(smsDestination({ user: { phone: "", new_phone: "919876543210" }, sms: {} })).toBe("+919876543210");
    expect(smsDestination({ user: { phone: "919000000001", new_phone: "919876543210" }, sms: {} })).toBeNull();
  });

  it("rejects numbers outside India and empty payloads", () => {
    expect(smsDestination({ sms: { phone: "15550000000" } })).toBeNull();
    expect(smsDestination({})).toBeNull();
  });
});

describe("OTP limits", () => {
  beforeEach(resetOtpLimits);
  const t = 1_000_000;

  it("blocks after the allowed number and frees up when the window ends", () => {
    const { max, windowMs } = OTP_LIMITS.send;
    for (let i = 0; i < max; i++) {
      expect(isOtpLimited("send", "+919876543210", t)).toBe(false);
      countOtp("send", "+919876543210", t);
    }
    expect(isOtpLimited("send", "+919876543210", t)).toBe(true);
    expect(isOtpLimited("send", "+919000000001", t)).toBe(false);
    expect(isOtpLimited("send", "+919876543210", t + windowMs)).toBe(false);
  });

  it("wrong-code tries start again after a new code", () => {
    for (let i = 0; i < OTP_LIMITS.verify.max; i++) countOtp("verify", "+919876543210", t);
    expect(isOtpLimited("verify", "+919876543210", t)).toBe(true);
    clearOtpCount("verify", "+919876543210");
    expect(isOtpLimited("verify", "+919876543210", t)).toBe(false);
  });
});
