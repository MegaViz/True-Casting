import {
  handleBase,
  handleCandidates,
  handleProblem,
  nextHandleChange,
  normalizeHandle,
} from "./handle";

describe("profile handles", () => {
  test("normalizes case and a leading @", () => {
    expect(normalizeHandle("  @Vijay.K ")).toBe("vijay.k");
  });

  test.each(["vijay", "abc", "v_k.99", "a".repeat(30), "007bond"])(
    "accepts %s",
    (handle) => expect(handleProblem(handle)).toBeNull(),
  );

  test.each([
    "ab",
    "a".repeat(31),
    "_vijay",
    "vijay.",
    "vi..jay",
    "vi._jay",
    "vi jay",
    "Vijay",
    "vijay-k",
    "viјay", // Cyrillic j
  ])("rejects the format of %s", (handle) =>
    expect(handleProblem(handle)).toBe("HANDLE_INVALID"),
  );

  test.each([
    "admin",
    "settings",
    "sign.in",
    "deleted_abc",
    "truecasting_hq",
    "the.official",
    "verified_star",
  ])("reserves %s", (handle) =>
    expect(handleProblem(handle)).toBe("HANDLE_RESERVED"),
  );

  test("does not reserve ordinary words containing staff terms", () => {
    expect(handleProblem("badminton_star")).toBeNull();
    expect(handleProblem("supportive_mom")).toBeNull();
  });

  test("builds a base from a display name", () => {
    expect(handleBase("Priya Sharma", "talent")).toBe("priya_sharma");
    expect(handleBase("Zoë  O'Neil!", "talent")).toBe("zoe_o_neil");
    expect(handleBase("ప్రియ", "talent")).toBe("talent");
    expect(handleBase("Admin", "company")).toBe("company");
    expect(handleBase("x".repeat(40), "talent")).toHaveLength(26);
  });

  test("suggests numbered candidates", () => {
    expect(handleCandidates("priya", 3)).toEqual(["priya", "priya2", "priya3"]);
  });

  test("allows a change 30 days after the last one", () => {
    const now = new Date("2026-12-31T00:00:00Z");
    expect(nextHandleChange(null, now)).toBeNull();
    expect(nextHandleChange(new Date("2026-11-30T00:00:00Z"), now)).toBeNull();
    expect(
      nextHandleChange(new Date("2026-12-15T00:00:00Z"), now)?.toISOString(),
    ).toBe("2027-01-14T00:00:00.000Z");
  });
});
