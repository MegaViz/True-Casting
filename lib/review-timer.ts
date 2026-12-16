const TARGET_MS = 24 * 3_600_000;

/** Time left of the 24-hour review target as HH:MM. */
export function reviewTimeLeft(submittedAt: string, now = Date.now()) {
  const left = Date.parse(submittedAt) + TARGET_MS - now;
  const minutes = Math.max(0, Math.floor(left / 60_000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    overdue: left <= 0,
    label: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`,
    tone: (left <= 0
      ? "danger"
      : left < 12 * 3_600_000
        ? "warning"
        : "success") as "danger" | "warning" | "success",
  };
}
