import { reviewTimeLeft } from "@/app/(app)/(admin)/admin/verifications/utils/review-timer";

const at = (hours: number) =>
  reviewTimeLeft(
    "2026-07-01T00:00:00Z",
    Date.parse("2026-07-01T00:00:00Z") + hours * 3_600_000,
  );

test("counts down from 24 hours and reports overdue", () => {
  expect(at(0)).toMatchObject({ label: "24:00", overdue: false });
  expect(at(20.5)).toMatchObject({ label: "03:30", tone: "warning" });
  expect(at(24)).toMatchObject({ label: "00:00", overdue: true });
});
