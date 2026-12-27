import { describe, expect, it } from "vitest";
import { calculateAge, requireAdult } from "../src/utils/security.js";
import { normalizeIndianMobile, parseIsoDateOnly } from "../src/utils/auth-input.js";

describe("adult gate", () => {
  it("calculates age and allows adults", () => { expect(calculateAge(new Date("1990-01-01"))).toBeGreaterThanOrEqual(18); expect(() => requireAdult(new Date("1990-01-01"))).not.toThrow(); });
  it("rejects an underage date", () => { expect(() => requireAdult(new Date())).toThrow(/18/); });
});

describe("registration input normalization", () => {
  it.each(["+916306843661", "916306843661", "06306843661", "6306843661"])("normalizes Indian mobile format %s", (mobile) => {
    expect(normalizeIndianMobile(mobile)).toBe("+916306843661");
  });

  it("rejects non-Indian mobile formats", () => {
    expect(normalizeIndianMobile("5123456789")).toBeNull();
    expect(normalizeIndianMobile("+12025550123")).toBeNull();
  });

  it("parses valid ISO date-only values and rejects impossible dates", () => {
    expect(parseIsoDateOnly("2004-01-20")?.toISOString()).toBe("2004-01-20T00:00:00.000Z");
    expect(parseIsoDateOnly("2004-02-30")).toBeNull();
    expect(parseIsoDateOnly("20-01-2004")).toBeNull();
  });
});
