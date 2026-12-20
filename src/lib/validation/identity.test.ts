import { describe, expect, it } from "@jest/globals";
import {
  gstinCheckDigit,
  gstinProblem,
  isPanFormat,
  normalizeGstin,
} from "@/lib/validation/identity";

describe("GSTIN", () => {
  it("accepts a valid GSTIN", () => {
    expect(gstinProblem("27AAPFU0939F1ZV")).toBeNull();
    expect(gstinCheckDigit("27AAPFU0939F1Z")).toBe("V");
  });

  it("normalises spaces, dashes and case", () => {
    expect(normalizeGstin("27aapfu 0939-f1zv")).toBe("27AAPFU0939F1ZV");
  });

  it("explains what is wrong", () => {
    expect(gstinProblem("27AAPFU0939F1Z")).toBe("length");
    expect(gstinProblem("27AAPFU0939F1ZX")).toBe("checksum");
    expect(gstinProblem("99AAPFU0939F1ZV")).toBe("state");
    expect(gstinProblem("2AAAPFU0939F1ZV")).toBe("format");
  });
});

describe("PAN", () => {
  it("checks the format", () => {
    expect(isPanFormat("ABCDE1234F")).toBe(true);
    expect(isPanFormat("ABCD1234F")).toBe(false);
  });
});
