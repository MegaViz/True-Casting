/** What a company's plan includes (seats, exports, badge, support). */
import { Injectable } from "@nestjs/common";
import { CacheService } from "../../core/cache/cache.service";
import { DomainError } from "../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import { SessionService } from "../../core/session/session.service";

export interface Entitlements {
  seats: number;
  exports: boolean;
  verifiedClientBadge: boolean;
  prioritySupport: boolean;
}

const NONE: Entitlements = {
  seats: 1,
  exports: false,
  verifiedClientBadge: false,
  prioritySupport: false,
};
const TTL_SECONDS = 60;
const key = (companyId: string) => `entitlements:${companyId}`;

export function entitlementsOf(perks: unknown): Entitlements {
  const p = (perks ?? {}) as Record<string, unknown>;
  const seats = Number(p.seats);
  return {
    seats: Number.isInteger(seats) && seats > 0 ? seats : NONE.seats,
    exports: p.exports === true,
    verifiedClientBadge: p.verifiedClientBadge === true,
    prioritySupport: p.prioritySupport === true,
  };
}

@Injectable()
export class EntitlementsService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly sessions: SessionService,
  ) {}

  async forCompany(companyId: string): Promise<Entitlements> {
    return this.cache.getOrSet(key(companyId), TTL_SECONDS, async () =>
      this.read(companyId),
    );
  }

  /** Uncached, for decisions that must not use a stale answer (seats). */
  async read(companyId: string, client: Tx = this.db): Promise<Entitlements> {
    const [subscription] = await client.subscription.findMany({
      // A late payment keeps the plan during its grace period.
      where: { companyId, status: { in: ["ACTIVE", "PAST_DUE"] } },
      select: { plan: { select: { perks: true } } },
      take: 1,
    });
    return subscription ? entitlementsOf(subscription.plan.perks) : NONE;
  }

  /** Company ids whose plan shows the verified client badge. */
  async badgeCompanies(companyIds: string[]): Promise<Set<string>> {
    const rows = await this.db.subscription.findMany({
      where: {
        companyId: { in: companyIds },
        status: { in: ["ACTIVE", "PAST_DUE"] },
      },
      select: { companyId: true, plan: { select: { perks: true } } },
    });
    return new Set(
      rows
        .filter((row) => entitlementsOf(row.plan.perks).verifiedClientBadge)
        .map((row) => row.companyId),
    );
  }

  async require(
    companyId: string,
    perk: "exports" | "prioritySupport",
  ): Promise<void> {
    if (!(await this.forCompany(companyId))[perk])
      throw new DomainError("PLAN_REQUIRED", { perk });
  }

  /** After any subscription change; also drops the cached company summary (badge). */
  async invalidate(companyId: string): Promise<void> {
    const changes = await runInTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM company_profiles WHERE id = ${companyId}::uuid FOR UPDATE`;
      const { seats } = await this.read(companyId, tx);
      const rows = await tx.companyMember.findMany({
        where: {
          companyId,
          role: "MEMBER",
          status: { in: ["ACTIVE", "SEAT_LOCKED"] },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { memberId: true, status: true },
      });
      const unlock = rows
        .slice(0, seats - 1)
        .filter((row) => row.status === "SEAT_LOCKED");
      const lock = rows
        .slice(seats - 1)
        .filter((row) => row.status === "ACTIVE");
      for (const [status, members] of [
        ["ACTIVE", unlock],
        ["SEAT_LOCKED", lock],
      ] as const) {
        if (members.length)
          await tx.companyMember.updateMany({
            where: {
              memberId: { in: members.map(({ memberId }) => memberId) },
            },
            data: { status },
          });
      }
      return { lock, unlock };
    });
    await this.cache.del(key(companyId));
    await this.cache.delByTag(`company:${companyId}`);
    await Promise.all(
      [...changes.lock, ...changes.unlock].map(({ memberId }) =>
        this.sessions.refreshWorkspace(memberId),
      ),
    );
  }
}
