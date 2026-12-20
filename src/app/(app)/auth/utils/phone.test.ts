import { describe, expect, it } from "@jest/globals";
import {
  formatNationalPhone,
  sanitizeNationalDigits,
  toE164Phone,
  validatePhone,
} from "@/app/(app)/auth/utils/phone";

describe("lib/phone", () => {
  it("formats Indian numbers in 5+5 groups", () => {
    expect(formatNationalPhone("9876543210", "IN")).toBe("98765 43210");
    expect(formatNationalPhone("98765", "IN")).toBe("98765");
    expect(formatNationalPhone("987654", "IN")).toBe("98765 4");
  });

  it("rejects Indian numbers starting with 0-5", () => {
    expect(validatePhone("5876543210", "IN")).toBe(
      "Indian mobile numbers must start with 6, 7, 8, or 9.",
    );
    expect(validatePhone("1234567890", "IN")).toBe(
      "Indian mobile numbers must start with 6, 7, 8, or 9.",
    );
  });

  it("accepts valid Indian mobile numbers starting with 6-9", () => {
    expect(validatePhone("9876543210", "IN")).toBeNull();
    expect(validatePhone("6000012345", "IN")).toBeNull();
    expect(toE164Phone("9876543210", "IN")).toBe("+919876543210");
  });

  it("strips pasted +91 or formatting for India", () => {
    expect(sanitizeNationalDigits("+91 98765-43210", "IN").digits).toBe(
      "9876543210",
    );
    expect(sanitizeNationalDigits("09876543210", "IN").digits).toBe(
      "9876543210",
    );
  });

  it("validates other countries via libphonenumber-js", () => {
    expect(validatePhone("2025550173", "US")).toBeNull();
    expect(toE164Phone("2025550173", "US")).toBe("+12025550173");
    expect(validatePhone("123", "US")).not.toBeNull();
  });
});
