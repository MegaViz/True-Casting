/**
 * Public profile handles (context/plans/public-handles.md): availability,
 * the first handle on profile creation, self-service and admin changes, and
 * resolution of current or retired handles. The only writer of
 * profile_handles and of the `handle` columns on talent/company profiles.
 */
import crypto from "node:crypto";
import { Injectable } from "@nestjs/common";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { CacheService } from "../../core/cache/cache.service";
import { DomainError } from "../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import {
  handleBase,
  handleCandidates,
  handleProblem,
  nextHandleChange,
  normalizeHandle,
} from "../../core/text/handle";
import {
  OffensiveMatcher,
  type OffensiveTermInput,
} from "../../core/text/offensive-matcher";

export type HandleOwner = { talentId: string } | { companyId: string };

export type HandleCheck =
  | { handle: string; available: true }
  | {
      handle: string;
      available: false;
      reason:
        | "HANDLE_INVALID"
        | "HANDLE_RESERVED"
        | "HANDLE_TAKEN"
        | "HANDLE_OFFENSIVE";
      suggestions: string[];
    };

/** What a handle points at; visibility rules are applied by the caller. */
export type ResolvedHandle =
  | {
      kind: "talent";
      id: string;
      handle: string;
      moved: boolean;
      memberStatus: string;
      visibility: string;
      isMinor: boolean;
      named: boolean;
    }
  | {
      kind: "company";
      id: string;
      handle: string;
      moved: boolean;
      memberStatus: string;
      named: boolean;
    }
  | { kind: "tombstone" };

const TERMS_KEY = "handles:offensive-terms:v1";

@Injectable()
export class HandlesService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly audit: AuditWriter,
  ) {}

  private async isOffensive(handle: string): Promise<boolean> {
    const terms = await this.cache.getOrSet<OffensiveTermInput[]>(
      TERMS_KEY,
      300,
      () =>
        this.db.offensiveTerm.findMany({
          where: { active: true },
          select: { term: true, match: true, severity: true },
        }),
    );
    // Separators become spaces so WORD terms match a handle's parts.
    return (
      new OffensiveMatcher(terms).find(handle.replace(/[._]/g, " ")).length > 0
    );
  }

  /** Free candidates, in order, from a list (one query). */
  private async free(candidates: string[], client: Tx | PrismaService) {
    const taken = await client.profileHandle.findMany({
      where: { handle: { in: candidates } },
      select: { handle: true },
    });
    const used = new Set(taken.map((row) => row.handle.toLowerCase()));
    return candidates.filter((c) => !used.has(c));
  }

  /** Up to three free handles derived from a name or a taken handle. */
  async suggestions(raw: string): Promise<string[]> {
    const base = handleBase(raw, "");
    if (!base || (await this.isOffensive(base))) return [];
    return (await this.free(handleCandidates(base, 12), this.db)).slice(0, 3);
  }

  async check(raw: string): Promise<HandleCheck> {
    const handle = normalizeHandle(raw);
    const problem = handleProblem(handle);
    const reason =
      problem ??
      ((await this.isOffensive(handle)) ? "HANDLE_OFFENSIVE" : null) ??
      ((await this.free([handle], this.db)).length === 0
        ? "HANDLE_TAKEN"
        : null);
    if (!reason) return { handle, available: true };
    return {
      handle,
      available: false,
      reason,
      suggestions: await this.suggestions(raw),
    };
  }

  /**
   * First handle of a new profile, derived from a name. The row is reserved
   * without an owner (the profile needs the handle before it exists), then
   * `attach` links it inside the same transaction. ON CONFLICT keeps a
   * concurrent claim of the same candidate from aborting the transaction.
   */
  async reserveInitial(
    tx: Tx,
    name: string,
    fallback: "talent" | "company",
  ): Promise<string> {
    const base = handleBase(name, fallback);
    // Nameless sign-ups (phone OTP) share one base; a random suffix keeps a
    // burst of them from queueing on the same unique-index keys.
    const random = () =>
      `${base.slice(0, 23)}_${crypto.randomBytes(4).readUInt32BE().toString(36).slice(0, 6)}`;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const pool =
        attempt === 0 && base !== fallback
          ? handleCandidates(base, 20)
          : [random()];
      for (const candidate of await this.free(pool, tx)) {
        const inserted = await tx.$queryRaw<{ handle: string }[]>`
          INSERT INTO profile_handles (handle) VALUES (${candidate})
          ON CONFLICT (handle) DO NOTHING RETURNING handle::text`;
        if (inserted.length > 0) return candidate;
      }
    }
    throw new DomainError("HANDLE_TAKEN");
  }

  async attach(tx: Tx, handle: string, owner: HandleOwner): Promise<void> {
    await tx.profileHandle.update({ where: { handle }, data: owner });
  }

  /**
   * Changes the owner's handle. Members may change once per 30 days (the first
   * change after the generated handle is free); staff renames skip the limit.
   * The old handle stays reserved and redirects to the new one.
   */
  async claim(
    owner: HandleOwner,
    raw: string,
    staff?: AuditActor,
  ): Promise<{ handle: string; changedAt: Date | null }> {
    const handle = normalizeHandle(raw);
    const problem = handleProblem(handle);
    if (problem) throw new DomainError(problem);
    if (await this.isOffensive(handle))
      throw new DomainError("HANDLE_RESERVED");

    const isTalent = "talentId" in owner;
    const ownerId = isTalent ? owner.talentId : owner.companyId;
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: lock, limit, retire and claim must share one transaction
    return runInTransaction(async (tx) => {
      const [current] = isTalent
        ? await tx.$queryRaw<{ handle: string; changed_at: Date | null }[]>`
            SELECT handle::text, handle_changed_at AS changed_at FROM talent_profiles
             WHERE id = ${ownerId}::uuid FOR UPDATE`
        : await tx.$queryRaw<{ handle: string; changed_at: Date | null }[]>`
            SELECT handle::text, handle_changed_at AS changed_at FROM company_profiles
             WHERE id = ${ownerId}::uuid FOR UPDATE`;
      if (!current) throw new DomainError("PROFILE_NOT_FOUND");
      if (current.handle.toLowerCase() === handle)
        return { handle, changedAt: current.changed_at };
      const nextChange = nextHandleChange(current.changed_at);
      if (!staff && nextChange)
        throw new DomainError("HANDLE_CHANGE_TOO_SOON", {
          nextChangeAt: nextChange.toISOString(),
        });

      const existing = await tx.profileHandle.findUnique({
        where: { handle },
        select: { talentId: true, companyId: true },
      });
      const ownOld =
        existing !== null &&
        (isTalent ? existing.talentId : existing.companyId) === ownerId;
      if (existing && !ownOld) throw new DomainError("HANDLE_TAKEN");

      const now = new Date();
      await tx.profileHandle.update({
        where: { handle: current.handle },
        data: { isCurrent: false, retiredAt: now },
      });
      if (ownOld) {
        await tx.profileHandle.update({
          where: { handle },
          data: { isCurrent: true, retiredAt: null },
        });
      } else {
        await tx.profileHandle.create({
          data: { handle, ...owner, isCurrent: true },
        });
      }
      // Staff renames (impersonation fixes) do not use up the member's change.
      const changedAt = staff ? current.changed_at : now;
      const data = { handle, handleChangedAt: changedAt };
      if (isTalent)
        await tx.talentProfile.update({ where: { id: ownerId }, data });
      else await tx.companyProfile.update({ where: { id: ownerId }, data });
      if (staff)
        await this.audit.write(tx, staff, {
          action: "profile.handle_rename",
          entityType: isTalent ? "talent_profile" : "company_profile",
          entityId: ownerId,
          before: { handle: current.handle },
          after: { handle },
        });
      return { handle, changedAt };
    });
  }

  /** Current or retired handle to its profile; null when the handle was never issued. */
  async resolve(raw: string): Promise<ResolvedHandle | null> {
    const handle = normalizeHandle(raw);
    if (handleProblem(handle) === "HANDLE_INVALID") return null;
    const row = await this.db.profileHandle.findUnique({
      where: { handle },
      select: {
        isCurrent: true,
        talent: {
          select: {
            id: true,
            handle: true,
            visibility: true,
            isMinor: true,
            displayName: true,
            member: { select: { status: true } },
          },
        },
        company: {
          select: {
            id: true,
            handle: true,
            companyName: true,
            member: { select: { status: true } },
          },
        },
      },
    });
    if (!row) return null;
    if (row.talent)
      return {
        kind: "talent",
        id: row.talent.id,
        handle: row.talent.handle,
        moved: !row.isCurrent,
        memberStatus: row.talent.member.status,
        visibility: row.talent.visibility,
        isMinor: row.talent.isMinor,
        named: row.talent.displayName.trim() !== "",
      };
    if (row.company)
      return {
        kind: "company",
        id: row.company.id,
        handle: row.company.handle,
        moved: !row.isCurrent,
        memberStatus: row.company.member.status,
        named: row.company.companyName.trim() !== "",
      };
    return { kind: "tombstone" };
  }

  /** Handle history of a profile, newest first (admin user page). */
  history(owner: HandleOwner) {
    return this.db.profileHandle.findMany({
      where: owner,
      orderBy: { createdAt: "desc" },
      select: {
        handle: true,
        isCurrent: true,
        createdAt: true,
        retiredAt: true,
      },
    });
  }
}
