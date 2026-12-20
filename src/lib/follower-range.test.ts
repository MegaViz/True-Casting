import { followerRange } from "@/lib/follower-range";

describe("followerRange", () => {
  it("formats both ends, one end, or none", () => {
    expect(followerRange(50_000, 250_000)).toBe("50K–250K");
    expect(followerRange(1_500_000, null)).toBe("1.5M+");
    expect(followerRange(null, 10_000)).toBe("Up to 10K");
    expect(followerRange(null, null)).toBe("Any");
  });
});
