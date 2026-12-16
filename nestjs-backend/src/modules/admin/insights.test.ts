import {
  type AlertInput,
  buildAlerts,
  cohortTable,
  funnel,
  istDay,
  istMidnight,
  stickiness,
  weekStart,
} from "./insights.rules";

test("days and weeks are IST, Monday first", () => {
  // 18:30 UTC is midnight IST.
  expect(istDay(new Date("2026-11-28T18:29:59Z"))).toBe("2026-11-28");
  expect(istDay(new Date("2026-11-28T18:30:00Z"))).toBe("2026-11-29");
  expect(istMidnight("2026-11-29").toISOString()).toBe(
    "2026-11-28T18:30:00.000Z",
  );
  expect(weekStart("2026-11-29")).toBe("2026-11-23"); // Sunday
  expect(weekStart("2026-11-23")).toBe("2026-11-23"); // Monday
});

test("retention never shows 0% for weeks that cannot be measured", () => {
  const rows = cohortTable({
    sizes: [
      { cohort: "2026-11-16", size: 4 },
      { cohort: "2026-11-02", size: 10 },
    ],
    active: [
      { cohort: "2026-11-02", week: "2026-11-09", members: 5 },
      { cohort: "2026-11-16", week: "2026-11-16", members: 4 },
    ],
    today: "2026-11-25",
    trackingSince: "2026-11-09",
    weeks: 4,
  });
  expect(rows).toEqual([
    // Week 0 precedes tracking; week 2 had nobody; week 3 is still running.
    { cohort: "2026-11-02", size: 10, weeks: [null, 50, 0, null] },
    { cohort: "2026-11-16", size: 4, weeks: [100, null, null, null] },
  ]);
  expect(
    cohortTable({
      sizes: [{ cohort: "2026-11-02", size: 1 }],
      active: [],
      today: "2026-11-25",
      trackingSince: null,
      weeks: 1,
    })[0]?.weeks,
  ).toEqual([null]);
});

test("stickiness and funnels do not divide by zero", () => {
  expect(stickiness([10, 20], 60)).toEqual({ averageDaily: 15, percent: 25 });
  expect(stickiness([], 0)).toEqual({ averageDaily: 0, percent: null });
  expect(
    funnel([
      ["signed_up", 8],
      ["applied", 2],
      ["selected", 0],
      ["paid", 0],
    ]).map((s) => s.fromStart),
  ).toEqual([null, 25, 0, 0]);
  expect(
    funnel([
      ["signed_up", 0],
      ["applied", 0],
    ])[1]?.fromStart,
  ).toBeNull();
});

const healthy: AlertInput = {
  database: true,
  redis: true,
  databaseTimezone: "UTC",
  rollupAgeMinutes: 10,
  outboxLagMinutes: 0,
  failedJobs: 0,
  openErrors24h: 0,
  deliveriesSent24h: 100,
  deliveriesFailed24h: 5,
  mediaStuck: 0,
  paymentsPaid7d: 3,
  paymentsFailed7d: 1,
  pastDueSubscriptions: 0,
  overdueVerifications: 0,
  openP0Reports: 0,
  overdueSupport: 0,
  staleLiveListings: 0,
  failedStaffSignIns24h: 4,
  pendingDeletions: 0,
};

test("a healthy platform raises no alerts, and small samples stay quiet", () => {
  expect(buildAlerts(healthy)).toEqual([]);
});

test("alerts are ordered by severity", () => {
  const keys = buildAlerts({
    ...healthy,
    pendingDeletions: 1,
    openErrors24h: 2,
    rollupAgeMinutes: null,
    paymentsPaid7d: 5,
    paymentsFailed7d: 5,
  }).map((a) => `${a.severity}:${a.key}`);
  expect(keys).toEqual([
    "critical:worker",
    "critical:payments",
    "warning:errors",
    "info:deletions",
  ]);
});
