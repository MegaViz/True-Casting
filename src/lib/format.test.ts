import { describe, expect, it } from "@jest/globals";
import {
  formatPaise,
  formatRange,
  formatRelative,
  humanize,
  maskPhone,
  rupeesToPaise,
  todayIst,
} from "@/lib/format";

describe("money", () => {
  it("formats paise as rupees with Indian grouping", () => {
    expect(formatPaise(15_000_000)).toBe("₹1,50,000");
    expect(formatPaise(150_050)).toBe("₹1,500.5");
    expect(formatPaise(null)).toBe("—");
  });

  it("converts typed rupees to integer paise", () => {
    expect(rupeesToPaise("1500.25")).toBe(150_025);
    expect(rupeesToPaise("")).toBeNull();
    expect(rupeesToPaise("-3")).toBeNull();
    expect(rupeesToPaise("abc")).toBeNull();
  });

  it("formats ranges", () => {
    expect(formatRange(10_000, 50_000)).toBe("₹100 – ₹500");
    expect(formatRange(null, 50_000)).toBe("₹500");
    expect(formatRange(null, null)).toBe("—");
  });
});

describe("dates", () => {
  it("uses IST for today", () => {
    // 20:00 UTC is 01:30 the next day in India.
    expect(todayIst(new Date("2026-03-01T20:00:00Z"))).toBe("2026-03-02");
  });

  it("formats relative times", () => {
    const now = new Date("2026-03-01T12:00:00Z");
    expect(formatRelative("2026-03-01T11:59:30Z", now)).toBe("just now");
    expect(formatRelative("2026-03-01T11:00:00Z", now)).toBe("1 h ago");
    expect(formatRelative("2026-02-27T12:00:00Z", now)).toBe("2 d ago");
  });
});

describe("text", () => {
  it("humanizes enum values", () => {
    expect(humanize("UNDER_REVIEW")).toBe("Under review");
    expect(humanize(null)).toBe("—");
  });

  it("masks phone numbers", () => {
    expect(maskPhone("+919876543210")).toBe("+91 ••••• 3210");
  });
});
