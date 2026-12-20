import {
  buckets,
  change,
  changeLabel,
  daily,
  periodSignals,
  previousPeriod,
  sum,
} from "@/app/(app)/(admin)/admin/utils/analytics";

const rows = [
  { day: "2026-07-01", dimension: "TALENT", value: 2 },
  { day: "2026-07-01", dimension: "COMPANY", value: 1 },
  { day: "2026-07-04", dimension: "TALENT", value: 5 },
];

describe("admin analytics helpers", () => {
  test("previous period has the same length", () => {
    expect(previousPeriod("2026-07-01", "2026-07-30")).toEqual({
      from: "2026-06-01",
      to: "2026-06-30",
    });
  });

  test("sums by range and dimension", () => {
    expect(sum(rows, "2026-07-01", "2026-07-03")).toBe(3);
    expect(sum(rows, "2026-07-01", "2026-07-04", "TALENT")).toBe(7);
  });

  test("change handles an empty previous period", () => {
    expect(change(5, 0)).toBeNull();
    expect(change(11, 10)).toBe(10);
    expect(changeLabel(0, 0)).toBe("No change");
    expect(changeLabel(9, 10)).toBe("-10% on previous period");
  });

  test("buckets cover every day exactly once", () => {
    const result = buckets(rows, "2026-07-01", "2026-07-30", 7);
    expect(result).toHaveLength(7);
    expect(result.reduce((n, b) => n + b.value, 0)).toBe(8);
    expect(result[6].end).toBe("2026-07-30");
  });

  test("daily fills days without data", () => {
    expect(daily(rows, "2026-07-01", "2026-07-04").map((d) => d.value)).toEqual(
      [3, 0, 0, 5],
    );
  });
});

describe("periodSignals", () => {
  it("compares the last period with the one before and finds the best", () => {
    const s = periodSignals([
      { label: "2026-11-01", end: "2026-11-04", value: 100 },
      { label: "2026-11-05", end: "2026-11-08", value: 300 },
      { label: "2026-11-09", end: "2026-11-12", value: 150 },
    ]);
    expect(s.growth).toBe("-50% on previous period");
    expect(s.best).toMatchObject({ label: "2026-11-05", share: 55 });
  });
  it("has no best period without revenue", () => {
    expect(periodSignals([{ label: "a", end: "a", value: 0 }]).best).toBeNull();
  });
});
