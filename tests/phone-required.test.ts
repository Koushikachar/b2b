import { describe, expect, it } from "vitest";
import { needsVerifiedPhone } from "../lib/auth/phone-required";
import { csvCell, customerLabel, filterAudienceByType, matchesSearch, parseAudienceType } from "../lib/supplier/customers";

const buyer = { user_type: "buyer", isStaff: false, phoneVerified: false };

describe("needsVerifiedPhone", () => {
  it("asks a buyer without a verified number", () => expect(needsVerifiedPhone(buyer, true)).toBe(true));

  it("leaves everyone else alone", () => {
    expect(needsVerifiedPhone({ ...buyer, phoneVerified: true }, true)).toBe(false);
    expect(needsVerifiedPhone({ ...buyer, isStaff: true }, true)).toBe(false);
    expect(needsVerifiedPhone({ ...buyer, user_type: "supplier" }, true)).toBe(false);
    expect(needsVerifiedPhone({ ...buyer, user_type: "admin" }, true)).toBe(false);
    expect(needsVerifiedPhone(null, true)).toBe(false);
  });

  it("never blocks while SMS is off", () => expect(needsVerifiedPhone(buyer, false)).toBe(false));
});

describe("customerLabel", () => {
  it("shows the mobile number when there is no name", () => {
    expect(customerLabel({ name: "Name not added", phone: "9643865377" })).toBe("+91 96438 65377");
    expect(customerLabel({ name: "Asha", phone: "9643865377" })).toBe("Asha");
    expect(customerLabel({ name: "Name not added", phone: "" })).toBe("Name not added");
  });
});

describe("audience search and type filter", () => {
  const row = { name: "Name not added", phone: "9643865377", email: "a@b.in", city: null };
  it("finds people by mobile as stored or as shown, email, and odd characters don't break it", () => {
    for (const q of ["96438", "+91 96438 65377", "A@B", " "]) expect(matchesSearch(row, q)).toBe(true);
    for (const q of ["zzz", "a,b(", '"']) expect(matchesSearch(row, q)).toBe(false);
  });
  it("filters by what describes them", () => {
    const list = [{ businessType: "dropshipper" }, { businessType: null }];
    expect(filterAudienceByType(list, "")).toHaveLength(2);
    expect(filterAudienceByType(list, "dropshipper")).toEqual([list[0]]);
    expect(filterAudienceByType(list, "none")).toEqual([list[1]]);
    expect(parseAudienceType("hacker")).toBe("");
  });
});

describe("csvCell (customer export)", () => {
  it("stops a customer's name running as a spreadsheet formula", () => {
    for (const bad of ["=HYPERLINK(1)", "+1+1", "-2", "@SUM(A1)", "\t=1"]) {
      expect(csvCell(bad).replace(/^"/, "")[0]).toBe("'");
    }
  });

  it("quotes commas and quotes, keeps plain values", () => {
    expect(csvCell('A, "B"')).toBe('"A, ""B"""');
    expect(csvCell("Asha")).toBe("Asha");
    expect(csvCell("+919876543210")).toBe("+919876543210");
    expect(csvCell(12)).toBe("12");
    expect(csvCell(null)).toBe("");
  });
});
