/** 09:00 IST summary email for staff who have it switched on. */
import { templateEmail } from "../../shared/emails/job";
import { Injectable, type OnModuleInit } from "@nestjs/common";
import {
  type Permission,
  resolvePermissions,
} from "../../common/auth/permissions";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import { PrismaService } from "../../core/prisma/prisma.service";
import { JobRegistry } from "../../core/queue/job-registry";
import { QueueService } from "../../core/queue/queue.service";

interface Summary {
  pending: number;
  overdue: number;
  reports: number;
  listings: number;
  talent: number;
  companies: number;
  revenue: bigint;
}

/** Each line only for staff who may open that section. */
function summaryLines(row: Summary, permissions: Permission[]): string[] {
  const lines: [Permission, string][] = [
    [
      "verifications.review",
      `Verifications waiting: ${row.pending} (${row.overdue} past 24 hours)`,
    ],
    ["reports.resolve", `Open high-priority reports: ${row.reports}`],
    ["listings.moderate", `Posts under review: ${row.listings}`],
    [
      "dashboard.read",
      `Sign-ups yesterday: ${row.talent} talent, ${row.companies} companies`,
    ],
    [
      "payments.manage",
      `Revenue yesterday: INR ${(Number(row.revenue) / 100).toLocaleString("en-IN")}`,
    ],
  ];
  return lines
    .filter(([permission]) => permissions.includes(permission))
    .map(([, line]) => line);
}

@Injectable()
export class AdminProcessor implements OnModuleInit {
  constructor(
    private readonly db: PrismaService,
    private readonly queues: QueueService,
    private readonly flags: FeatureFlagsService,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.register("admin.daily_summary", () => this.dailySummary());
  }

  async dailySummary(): Promise<void> {
    if (!(await this.flags.isEnabled("emailNotifications"))) return;
    const today = new Date(Date.now() + 330 * 60_000)
      .toISOString()
      .slice(0, 10);
    const to = new Date(`${today}T00:00:00+05:30`);
    const from = new Date(to.getTime() - 86_400_000);
    const overdue = new Date(Date.now() - 86_400_000);
    const [row] = await this.db.$queryRaw<Summary[]>`SELECT
        ((SELECT count(*) FROM company_verifications WHERE status = 'UNDER_REVIEW')
         + (SELECT count(*) FROM kyc_submissions WHERE status = 'PENDING')
         + (SELECT count(*) FROM guardian_consents WHERE status = 'PENDING' AND archived_at IS NULL))::int AS pending,
        (SELECT count(*) FROM company_verifications WHERE status = 'UNDER_REVIEW' AND submitted_at < ${overdue}::timestamptz)::int AS overdue,
        (SELECT count(*) FROM reports WHERE status <> 'RESOLVED' AND priority <= 1)::int AS reports,
        (SELECT count(*) FROM listings WHERE status = 'UNDER_REVIEW')::int AS listings,
        (SELECT count(*) FROM "Member" WHERE account_type = 'TALENT' AND "createdAt" >= ${from}::timestamptz AT TIME ZONE 'UTC' AND "createdAt" < ${to}::timestamptz AT TIME ZONE 'UTC')::int AS talent,
        (SELECT count(*) FROM "Member" WHERE account_type = 'COMPANY' AND "createdAt" >= ${from}::timestamptz AT TIME ZONE 'UTC' AND "createdAt" < ${to}::timestamptz AT TIME ZONE 'UTC')::int AS companies,
        (SELECT COALESCE(sum(total_paise), 0) FROM orders WHERE status = 'PAID' AND fulfilled_at >= ${from}::timestamptz AND fulfilled_at < ${to}::timestamptz)::bigint AS revenue`;
    if (!row) return;
    const staff = await this.db.member.findMany({
      where: {
        role: { in: ["Admin", "Support"] },
        status: "ACTIVE",
        email: { not: null },
        notificationPreferences: {
          none: { category: "STAFF_SUMMARY", channel: "EMAIL", enabled: false },
        },
      },
      select: {
        id: true,
        email: true,
        role: true,
        staffRole: { select: { sections: true } },
      },
    });
    for (const member of staff) {
      const lines = summaryLines(
        row,
        resolvePermissions(member.role, member.staffRole?.sections ?? null),
      );
      if (lines.length === 0) continue;
      await this.queues.add(
        "email.send",
        templateEmail("staff_alert", member.email as string, {
          title: `Daily summary, ${today}`,
          paragraphs: lines,
        }),
        { jobId: `email:daily-summary:${today}:${member.id}` },
      );
    }
  }
}
