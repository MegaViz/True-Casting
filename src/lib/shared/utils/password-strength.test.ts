import { describe, expect, it } from "@jest/globals";
import {
  evaluatePasswordStrength,
  loadZxcvbn,
  PASSWORD_COMPLEXITY_PATTERN,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/lib/shared/utils/password-strength";

describe("password policy mirrors the API", () => {
  it("uses the same length bounds as the backend", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    expect(PASSWORD_MAX_LENGTH).toBe(128);
  });

  it("requires an uppercase letter, a digit and a symbol", () => {
    expect(PASSWORD_COMPLEXITY_PATTERN.test("Str0ng-Passw0rd!")).toBe(true);
    expect(PASSWORD_COMPLEXITY_PATTERN.test("alllowercase1!")).toBe(false);
    expect(PASSWORD_COMPLEXITY_PATTERN.test("NoDigits-Here!")).toBe(false);
    expect(PASSWORD_COMPLEXITY_PATTERN.test("NoSymbols123")).toBe(false);
  });
});

describe("evaluatePasswordStrength", () => {
  it("is neutral until zxcvbn has loaded", () => {
    const result = evaluatePasswordStrength("Str0ng-Passw0rd!");
    expect(result.label).toBe("");
    expect(result.barWidthClass).toBe("w-0");
    expect(result.isAcceptable).toBe(true);
  });

  it("scores with the loaded zxcvbn", async () => {
    const zxcvbn = await loadZxcvbn();
    expect(evaluatePasswordStrength("password", zxcvbn).score).toBeLessThan(2);
    expect(
      evaluatePasswordStrength("c0rrect-Horse-battery-Staple!", zxcvbn).score,
    ).toBeGreaterThanOrEqual(3);
  });
});
