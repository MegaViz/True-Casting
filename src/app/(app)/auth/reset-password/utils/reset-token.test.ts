import { readResetToken } from "@/app/(app)/auth/reset-password/utils/reset-token";

describe("readResetToken", () => {
  it("reads the fragment", () => {
    expect(readResetToken("#token=abc_DEF-1", "")).toBe("abc_DEF-1");
  });
  it("decodes percent escapes", () => {
    expect(readResetToken("#token=a%2Bb", "")).toBe("a+b");
  });
  it("still reads the old query form", () => {
    expect(readResetToken("", "?token=legacy")).toBe("legacy");
  });
  it("prefers the fragment", () => {
    expect(readResetToken("#token=new", "?token=old")).toBe("new");
  });
  it("returns null without a token", () => {
    expect(readResetToken("", "")).toBeNull();
    expect(readResetToken("#other=1", "?x=2")).toBeNull();
  });
});
