import { describe, expect, it } from "vitest";

import { cleanIssn, isValidIssn, normalizeIssn } from "@/lib/issn";
import { issnCheckDigit, testIssn } from "../fixtures/sk-fixture";

describe("ISSN utilities", () => {
  it("normalises spacing, dashes and lower-case x", () => {
    expect(normalizeIssn("0317 847x")).toBe("0317-847X");
    expect(normalizeIssn("2049-3630")).toBe("2049-3630");
    expect(normalizeIssn("12345")).toBeNull();
    expect(normalizeIssn(null)).toBeNull();
  });

  it("validates the ISO 3297 modulus-11 check digit", () => {
    expect(isValidIssn("0317-8471")).toBe(true);
    expect(isValidIssn("2049-3630")).toBe(true);
    expect(isValidIssn("2049-3631")).toBe(false);
    expect(isValidIssn("0000-006X")).toBe(true); // check digit 10 is written as X
    expect(isValidIssn("0000-0061")).toBe(false);
  });

  it("keeps unreadable values for the reviewer instead of guessing", () => {
    expect(cleanIssn(" - ")).toBeNull();
    expect(cleanIssn("tidak ada")).toBeNull();
    expect(cleanIssn("1234-56")).toBe("1234-56");
  });

  it("fixture ISSNs are valid", () => {
    for (let i = 0; i < 50; i++) expect(isValidIssn(testIssn(i))).toBe(true);
    expect(issnCheckDigit("0317847")).toBe("1");
  });
});
