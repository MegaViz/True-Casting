/**
 * Member-to-member blocks. Effects (hidden in feeds, search and applicant
 * lists; no new applications or messages either way) are enforced by the
 * modules that read `isBlockedEitherWay` / `blockedPeers`.
 */
import { Injectable } from "@nestjs/common";
import { CacheService } from "../../core/cache/cache.service";
import { DomainError } from "../../core/errors/domain-error";
import { PrismaService, type Tx } from "../../core/prisma/prisma.service";
import { activeCompanyMembership } from "../company/company-directory.service";

const peersKey = (memberId: string) => `blocks:${memberId}`;

@Injectable()
export class BlocksService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async blockedCompanies(memberId: string): Promise<string[]> {
    const peers = await this.blockedPeers(memberId);
    const memberships = await this.db.companyMember.findMany({
      where: { ...activeCompanyMembership, memberId: { in: peers } },
      distinct: ["companyId"],
      select: { companyId: true },
    });
    return memberships.map(({ companyId }) => companyId);
  }

  async blockedPeersOfCompany(
    companyId: string,
    client: Tx = this.db,
  ): Promise<string[]> {
    const memberships = await client.companyMember.findMany({
      where: { ...activeCompanyMembership, companyId },
      select: { memberId: true },
    });
    const ids = memberships.map(({ memberId }) => memberId);
    const rows = await client.block.findMany({
      where: {
        OR: [
          { blockerMemberId: { in: ids } },
          { blockedMemberId: { in: ids } },
        ],
      },
      select: { blockerMemberId: true, blockedMemberId: true },
    });
    const members = new Set(ids);
    return [
      ...new Set(
        rows.map((row) =>
          members.has(row.blockerMemberId)
            ? row.blockedMemberId
            : row.blockerMemberId,
        ),
      ),
    ];
  }

  /** The cached peer list of both members changes with every block or unblock. */
  private forget(a: string, b: string): Promise<void> {
    return this.cache.del(peersKey(a), peersKey(b));
  }

  async block(
    blockerId: string,
    blockedId: string,
  ): Promise<{ created: boolean }> {
    if (blockerId === blockedId) throw new DomainError("CANNOT_TARGET_SELF");
    const target = await this.db.member.findFirst({
      where: { id: blockedId, role: "member" },
      select: { id: true },
    });
    if (!target) throw new DomainError("NOT_FOUND");
    const result = await this.db.block.createMany({
      data: [{ blockerMemberId: blockerId, blockedMemberId: blockedId }],
      skipDuplicates: true,
    });
    await this.forget(blockerId, blockedId);
    return { created: result.count === 1 };
  }

  async unblock(blockerId: string, blockedId: string): Promise<void> {
    await this.db.block.deleteMany({
      where: { blockerMemberId: blockerId, blockedMemberId: blockedId },
    });
    await this.forget(blockerId, blockedId);
  }

  async list(blockerId: string) {
    const rows = await this.db.block.findMany({
      where: { blockerMemberId: blockerId },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    return rows.map((row) => ({
      memberId: row.blockedMemberId,
      blockedAt: row.createdAt,
    }));
  }

  async isBlockedEitherWay(a: string, b: string, tx?: Tx): Promise<boolean> {
    const client = tx ?? this.db;
    const hit = await client.block.findFirst({
      where: {
        OR: [
          { blockerMemberId: a, blockedMemberId: b },
          { blockerMemberId: b, blockedMemberId: a },
        ],
      },
      select: { createdAt: true },
    });
    return hit !== null;
  }

  /** Which of `memberIds` are blocked by, or block, `viewerId` (one query). */
  async blockedAmong(
    viewerId: string,
    memberIds: string[],
  ): Promise<Set<string>> {
    if (memberIds.length === 0) return new Set();
    const rows = await this.db.block.findMany({
      where: {
        OR: [
          { blockerMemberId: viewerId, blockedMemberId: { in: memberIds } },
          { blockedMemberId: viewerId, blockerMemberId: { in: memberIds } },
        ],
      },
      select: { blockerMemberId: true, blockedMemberId: true },
    });
    return new Set(
      rows.map((r) =>
        r.blockerMemberId === viewerId ? r.blockedMemberId : r.blockerMemberId,
      ),
    );
  }

  /** Every member blocked by or blocking `memberId` (for list filters). */
  async blockedPeers(memberId: string): Promise<string[]> {
    return this.cache.getOrSet(peersKey(memberId), 300, async () => {
      const rows = await this.db.block.findMany({
        where: {
          OR: [{ blockerMemberId: memberId }, { blockedMemberId: memberId }],
        },
        select: { blockerMemberId: true, blockedMemberId: true },
        take: 5_000,
      });
      return [
        ...new Set(
          rows.map((r) =>
            r.blockerMemberId === memberId
              ? r.blockedMemberId
              : r.blockerMemberId,
          ),
        ),
      ];
    });
  }
}
