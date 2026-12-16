/** Staff report queue: search, sort, and who reported whom (batched lookups). */
import { Injectable } from "@nestjs/common";
import { type Prisma, type Report, ReportReason } from "@prisma/client";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { PrismaService } from "../../core/prisma/prisma.service";
import { reportDto } from "../reports/reports.service";
import type { AdminReportsQuery } from "./dto/safety.dto";

const EXCERPT = 80;

type Cursor = { p: number; at: string; id: string };

const ORDER = {
  priority: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  oldest: [{ createdAt: "asc" }, { id: "asc" }],
  newest: [{ createdAt: "desc" }, { id: "desc" }],
} satisfies Record<string, Prisma.ReportOrderByWithRelationInput[]>;

function afterCursor(
  sort: AdminReportsQuery["sort"],
  cursor: string | undefined,
): Prisma.ReportWhereInput {
  const after = decodeCursor<Cursor>(cursor);
  if (!after) return {};
  const at = new Date(after.at);
  if (sort === "newest")
    return {
      OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: after.id } }],
    };
  const later = [
    { createdAt: { gt: at } },
    { createdAt: at, id: { gt: after.id } },
  ];
  if (sort === "oldest") return { OR: later };
  return {
    OR: [
      { priority: { gt: after.p } },
      ...later.map((rest) => ({ priority: after.p, ...rest })),
    ],
  };
}

@Injectable()
export class ReportQueueService {
  constructor(private readonly db: PrismaService) {}

  private async search(q: string): Promise<Prisma.ReportWhereInput> {
    const contains = { contains: q, mode: "insensitive" as const };
    const members = await this.db.member.findMany({
      where: {
        OR: [
          { firstName: contains },
          { lastName: contains },
          { username: contains },
          { talentProfile: { displayName: contains } },
          { companyProfile: { companyName: contains } },
        ],
      },
      select: { id: true },
      take: 200,
    });
    const ids = members.map((m) => m.id);
    const needle = q.toLowerCase().replace(/\s+/g, "_");
    return {
      OR: [
        { reporterMemberId: { in: ids } },
        { targetMemberId: { in: ids } },
        {
          reason: {
            in: Object.values(ReportReason).filter((r) =>
              r.toLowerCase().includes(needle),
            ),
          },
        },
        ...(/^[0-9a-f-]{36}$/i.test(q) ? [{ id: q }] : []),
      ],
    };
  }

  async list(query: AdminReportsQuery) {
    const [rows, openBySource] = await Promise.all([
      this.db.report.findMany({
        where: {
          ...(query.status === "ALL"
            ? {}
            : { status: query.status ?? { not: "RESOLVED" } }),
          ...(query.source?.length ? { source: { in: query.source } } : {}),
          ...(query.priority !== undefined ? { priority: query.priority } : {}),
          AND: [
            query.q ? await this.search(query.q) : {},
            afterCursor(query.sort, query.cursor),
          ],
        },
        orderBy: ORDER[query.sort],
        take: query.limit + 1,
      }),
      this.db.report.groupBy({
        by: ["source"],
        where: { status: { not: "RESOLVED" } },
        _count: { _all: true },
      }),
    ]);
    const counts = openBySource.reduce(
      (acc, row) => {
        if (row.source === "AUTO_FLAG") acc.autoFlag += row._count._all;
        else acc.user += row._count._all;
        return acc;
      },
      { autoFlag: 0, user: 0 },
    );
    const context = await this.context(rows);
    return {
      ...toPage(
        rows,
        query.limit,
        (row) => ({
          ...reportDto(row),
          reporterMemberId: row.reporterMemberId,
          targetMemberId: row.targetMemberId,
          assignedTo: row.assignedTo,
          ...context(row),
        }),
        (row): Cursor => ({
          p: row.priority,
          at: row.createdAt.toISOString(),
          id: row.id,
        }),
      ),
      counts,
    };
  }

  private async context(rows: Report[]) {
    const memberIds = rows.flatMap((row) =>
      [row.reporterMemberId, row.targetMemberId].filter(
        (id): id is string => id !== null,
      ),
    );
    const targets = (type: Report["targetType"]) =>
      rows.filter((r) => r.targetType === type).map((r) => r.targetId);
    const [members, listings, messages] = await Promise.all([
      this.db.member.findMany({
        where: { id: { in: [...new Set(memberIds)] } },
        select: {
          id: true,
          firstName: true,
          username: true,
          talentProfile: { select: { displayName: true } },
          companyProfile: { select: { companyName: true } },
        },
      }),
      this.db.listing.findMany({
        where: { id: { in: targets("LISTING") } },
        select: { id: true, title: true },
      }),
      this.db.chatMessage.findMany({
        where: {
          id: {
            in: targets("MESSAGE")
              .filter((id) => /^\d{1,19}$/.test(id))
              .map((id) => BigInt(id)),
          },
        },
        select: { id: true, bodyMasked: true },
      }),
    ]);
    const names = new Map(
      members.map((m) => [
        m.id,
        m.talentProfile?.displayName ||
          m.companyProfile?.companyName ||
          m.firstName ||
          m.username,
      ]),
    );
    const titles = new Map(listings.map((l) => [l.id, l.title]));
    const texts = new Map(messages.map((m) => [m.id.toString(), m.bodyMasked]));
    const nameOf = (id: string | null) =>
      id === null ? null : (names.get(id) ?? null);
    const labelOf = (row: Report) => {
      const target = nameOf(row.targetMemberId);
      if (row.targetType === "LISTING")
        return `Campaign: ${titles.get(row.targetId) ?? "removed"}`;
      if (row.targetType === "MEMBER") return `Profile: ${target ?? "removed"}`;
      return `${nameOf(row.reporterMemberId) ?? "Auto-flag"} → ${target ?? "unknown"}`;
    };
    return (row: Report) => ({
      reporterName: nameOf(row.reporterMemberId),
      targetName: nameOf(row.targetMemberId),
      targetLabel: labelOf(row),
      // Only masked text ever reaches the list.
      excerpt: (texts.get(row.targetId) ?? row.details ?? "").slice(0, EXCERPT),
    });
  }
}
