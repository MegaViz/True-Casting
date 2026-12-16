/** Pure rules behind the leadership insights (unit tested; no I/O). */

const DAY = 86_400_000;
const IST_OFFSET = 330 * 60_000;

/** YYYY-MM-DD in IST. */
export const istDay = (at: Date = new Date()): string =>
  new Date(at.getTime() + IST_OFFSET).toISOString().slice(0, 10);

/** Midnight IST of a YYYY-MM-DD day. */
export const istMidnight = (day: string): Date =>
  new Date(Date.parse(`${day}T00:00:00Z`) - IST_OFFSET);

export const addDays = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY)
    .toISOString()
    .slice(0, 10);

/** Monday of the week a day belongs to. */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** Percentage with one decimal, or null when there is nothing to divide by. */
export const rate = (part: number, whole: number): number | null =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;

export interface CohortRow {
  cohort: string;
  size: number;
  /** Percentage active per week after signup; null = not measurable (yet). */
  weeks: (number | null)[];
}

/**
 * Weekly retention. A cell is null until its week is over, and for weeks that
 * began before activity tracking: "no data" must never read as 0 % retained.
 */
export function cohortTable(input: {
  sizes: { cohort: string; size: number }[];
  active: { cohort: string; week: string; members: number }[];
  today: string;
  trackingSince: string | null;
  weeks: number;
}): CohortRow[] {
  const active = new Map(
    input.active.map((row) => [`${row.cohort}|${row.week}`, row.members]),
  );
  return [...input.sizes]
    .sort((a, b) => a.cohort.localeCompare(b.cohort))
    .map(({ cohort, size }) => ({
      cohort,
      size,
      weeks: Array.from({ length: input.weeks }, (_, i) => {
        const week = addDays(cohort, i * 7);
        const over = addDays(week, 7) <= input.today;
        if (!over || !input.trackingSince || week < input.trackingSince)
          return null;
        return rate(active.get(`${cohort}|${week}`) ?? 0, size);
      }),
    }));
}

/** Average daily actives as a share of monthly actives. */
export function stickiness(
  daily: number[],
  monthly: number,
): { averageDaily: number; percent: number | null } {
  const averageDaily = daily.length
    ? daily.reduce((a, b) => a + b, 0) / daily.length
    : 0;
  return {
    averageDaily: Math.round(averageDaily),
    percent: rate(averageDaily, monthly),
  };
}

export interface FunnelStep {
  key: string;
  value: number;
  /** Share of the first step. Steps may be skipped, so a previous-step share could pass 100 %. */
  fromStart: number | null;
}

export function funnel(steps: [key: string, value: number][]): FunnelStep[] {
  const start = steps[0]?.[1] ?? 0;
  return steps.map(([key, value], i) => ({
    key,
    value,
    fromStart: i === 0 ? null : rate(value, start),
  }));
}

export interface AlertInput {
  database: boolean;
  redis: boolean;
  /** Prisma sends and reads dates as UTC wall time: any other session zone shifts them. */
  databaseTimezone: string;
  /** Minutes since the worker last wrote metrics; null = never. */
  rollupAgeMinutes: number | null;
  outboxLagMinutes: number;
  failedJobs: number;
  openErrors24h: number;
  deliveriesSent24h: number;
  deliveriesFailed24h: number;
  mediaStuck: number;
  paymentsPaid7d: number;
  paymentsFailed7d: number;
  pastDueSubscriptions: number;
  overdueVerifications: number;
  openP0Reports: number;
  overdueSupport: number;
  staleLiveListings: number;
  failedStaffSignIns24h: number;
  pendingDeletions: number;
}

export interface Alert {
  key: string;
  severity: "critical" | "warning" | "info";
  title: string;
  href: string;
}

/** What leadership should look at now, most severe first. */
export function buildAlerts(i: AlertInput): Alert[] {
  const deliveries = i.deliveriesSent24h + i.deliveriesFailed24h;
  const payments = i.paymentsPaid7d + i.paymentsFailed7d;
  const rules: [boolean, Alert["severity"], string, string, string][] = [
    [
      !i.database,
      "critical",
      "database",
      "Database is not responding",
      "/admin/system",
    ],
    [
      !["UTC", "Etc/UTC", "GMT"].includes(i.databaseTimezone),
      "critical",
      "timezone",
      `The database runs in ${i.databaseTimezone}; it must run in UTC or times are shifted`,
      "/admin/system",
    ],
    [!i.redis, "critical", "redis", "Redis is not responding", "/admin/system"],
    [
      i.rollupAgeMinutes === null || i.rollupAgeMinutes > 45,
      "critical",
      "worker",
      i.rollupAgeMinutes === null
        ? "The background worker has never written metrics"
        : `The background worker has been silent for ${Math.round(i.rollupAgeMinutes)} minutes`,
      "/admin/system",
    ],
    [
      i.outboxLagMinutes > 5,
      "critical",
      "outbox",
      `Notifications and emails are delayed by ${Math.round(i.outboxLagMinutes)} minutes`,
      "/admin/system",
    ],
    [
      i.openP0Reports > 0,
      "critical",
      "p0",
      `${i.openP0Reports} minor-safety report(s) open`,
      "/admin/reports?priority=0",
    ],
    [
      payments >= 5 && i.paymentsFailed7d / payments > 0.2,
      "critical",
      "payments",
      `${Math.round((i.paymentsFailed7d / Math.max(1, payments)) * 100)}% of payments failed in the last 7 days`,
      "/admin/payments?status=FAILED",
    ],
    [
      i.openErrors24h > 0,
      "warning",
      "errors",
      `${i.openErrors24h} unresolved server error(s) in the last 24 hours`,
      "/admin/system?tab=errors",
    ],
    [
      i.failedJobs > 0,
      "warning",
      "jobs",
      `${i.failedJobs} background job(s) failed permanently`,
      "/admin/system?tab=queues",
    ],
    [
      deliveries >= 10 && i.deliveriesFailed24h / deliveries > 0.1,
      "warning",
      "deliveries",
      `${Math.round((i.deliveriesFailed24h / Math.max(1, deliveries)) * 100)}% of notifications failed in the last 24 hours`,
      "/admin/system",
    ],
    [
      i.mediaStuck > 0,
      "warning",
      "media",
      `${i.mediaStuck} upload(s) stuck in processing`,
      "/admin/system",
    ],
    [
      i.failedStaffSignIns24h >= 5,
      "warning",
      "staff-sign-in",
      `${i.failedStaffSignIns24h} failed staff sign-ins in the last 24 hours`,
      "/admin/audit?action=staff.sign_in_failed",
    ],
    [
      i.overdueVerifications > 0,
      "warning",
      "verifications",
      `${i.overdueVerifications} verification(s) past the 24-hour target`,
      "/admin/verifications",
    ],
    [
      i.overdueSupport > 0,
      "warning",
      "support",
      `${i.overdueSupport} support conversation(s) waiting more than 24 hours`,
      "/admin/support",
    ],
    [
      i.pastDueSubscriptions > 0,
      "warning",
      "past-due",
      `${i.pastDueSubscriptions} subscription(s) past due`,
      "/admin/analytics?view=revenue",
    ],
    [
      i.staleLiveListings > 0,
      "info",
      "stale-listings",
      `${i.staleLiveListings} live post(s) have no applicants after 7 days`,
      "/admin/analytics?view=marketplace",
    ],
    [
      i.pendingDeletions > 0,
      "info",
      "deletions",
      `${i.pendingDeletions} account(s) scheduled for deletion`,
      "/admin/users?type=SUSPENDED&status=PENDING_DELETION",
    ],
  ];
  const order = { critical: 0, warning: 1, info: 2 };
  return rules
    .filter(([when]) => when)
    .map(([, severity, key, title, href]) => ({ key, severity, title, href }))
    .sort((a, b) => order[a.severity] - order[b.severity]);
}
