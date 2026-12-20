import {
  isHandleShaped,
  normalizeHandle,
  profilePath,
} from "@/lib/profile-urls";

describe("profile urls", () => {
  test("builds talent and company paths", () => {
    expect(profilePath("talent", "vijay")).toBe("/@vijay");
    expect(profilePath("company", "lens.studio")).toBe("/c/lens.studio");
  });

  test("normalizes raw and encoded route segments", () => {
    expect(normalizeHandle("@Vijay")).toBe("vijay");
    expect(normalizeHandle("%40Vijay_K")).toBe("vijay_k");
    expect(normalizeHandle("%E0%A4")).toBe("%e0%a4");
  });

  test.each(["vijay", "v.k_99", "abc"])("accepts %s", (handle) =>
    expect(isHandleShaped(handle)).toBe(true),
  );

  test.each(["ab", "_vijay", "vi..jay", "vijay-k", "a".repeat(31)])(
    "rejects %s",
    (handle) => expect(isHandleShaped(handle)).toBe(false),
  );
});
