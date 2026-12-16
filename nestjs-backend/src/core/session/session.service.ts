/**
 * Session snapshot cache (A8 / G8) and invalidation.
 *
 * JwtAuthGuard reads `sess:{sid}` (60 s) instead of querying the member and
 * the refresh family on every request; on a miss it loads both from Postgres.
 * Revocation stays immediate because every revoking path deletes the
 * snapshot synchronously and publishes `session.revoked` so sockets drop.
 */
import { Injectable } from "@nestjs/common";
import type { ClientKind } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { resolvePermissions } from "../../common/auth/permissions";
import { CacheService } from "../cache/cache.service";
import { mfaMethodOf } from "../../modules/auth/mfa/mfa.rules";
import { PrismaService } from "../prisma/prisma.service";
import { CHANNELS, RedisService } from "../redis/redis.service";

const SNAPSHOT_TTL_SECONDS = 60;
// v3: AuthUser gained `authVersion` and `mfaMethod` (an old shape must never be read back).
const snapshotKey = (sid: string) => `sess:v3:${sid}`;
const tombstoneKey = (sid: string) => `sess:tomb:${sid}`;
const TOMBSTONE_SECONDS = 60;

/** Writes a snapshot only when no tombstone exists and nothing is cached: a late stale write cannot undo a revocation (S6). */
const CACHE_IF_LIVE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
return redis.call('SET', KEYS[2], ARGV[1], 'NX', 'EX', ARGV[2]) and 1 or 0`;

export interface SessionRevokedMessage {
  memberId: string;
  /** Only this family was revoked; omitted = every session of the member. */
  sid?: string;
  /** Drop workspace socket access while keeping the member's sign-in session. */
  workspaceChanged?: boolean;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly redis: RedisService,
  ) {}

  /** Snapshot for a live session family, or null when it is gone/expired. */
  async load(sid: string, memberId: string): Promise<AuthUser | null> {
    const cached = await this.cache.get<AuthUser>(snapshotKey(sid));
    if (cached && cached.id === memberId && cached.familyExpiresAt > Date.now())
      return cached;
    const fresh = await this.build(sid, memberId);
    if (fresh) {
      // Best effort: a failed cache write only costs a database read next time.
      await this.redis.cache
        .eval(
          CACHE_IF_LIVE_LUA,
          2,
          this.redis.key(tombstoneKey(sid)),
          this.redis.key(snapshotKey(sid)),
          JSON.stringify(fresh),
          SNAPSHOT_TTL_SECONDS,
        )
        .catch(() => undefined);
    }
    return fresh;
  }

  /** Revocation: drop the snapshot and leave a tombstone so nothing stale is cached for a minute. */
  private async drop(sids: string[]): Promise<void> {
    if (sids.length === 0) return;
    const pipeline = this.redis.cache.multi();
    for (const sid of sids) {
      pipeline.set(
        this.redis.key(tombstoneKey(sid)),
        "1",
        "EX",
        TOMBSTONE_SECONDS,
      );
      pipeline.del(this.redis.key(snapshotKey(sid)));
    }
    await pipeline.exec().catch(() => undefined);
  }

  private async build(sid: string, memberId: string): Promise<AuthUser | null> {
    const [member, live] = await Promise.all([
      this.db.member.findUnique({
        where: { id: memberId },
        select: {
          id: true,
          role: true,
          staffRole: { select: { name: true, sections: true } },
          accountType: true,
          status: true,
          statusReason: true,
          sessionVersion: true,
          authVersion: true,
          onboardingStep: true,
          locale: true,
          mfaEnabledAt: true,
          mfaMethod: true,
          mfaTotpSecretEnc: true,
          talentProfile: { select: { id: true, isMinor: true } },
          companyMembership: {
            select: {
              role: true,
              status: true,
              company: {
                select: {
                  id: true,
                  verificationStatus: true,
                  member: { select: { status: true } },
                },
              },
            },
          },
        },
      }),
      this.db.refreshToken.findFirst({
        where: {
          family: sid,
          memberId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { expiresAt: true, clientKind: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);
    if (!member || !live || member.status === "DELETED") return null;
    const membership = member.companyMembership;
    const seatLocked =
      !!membership &&
      (membership.status !== "ACTIVE" ||
        (membership.role === "MEMBER" &&
          membership.company.member.status !== "ACTIVE"));
    const company = seatLocked ? null : membership?.company;
    return {
      id: member.id,
      sid,
      role: member.role,
      permissions: resolvePermissions(
        member.role,
        member.staffRole?.sections ?? null,
      ),
      staffRoleName: member.staffRole?.name ?? null,
      accountType: member.accountType,
      status: member.status,
      statusReason: member.statusReason,
      sessionVersion: member.sessionVersion,
      authVersion: member.authVersion,
      onboardingStep: member.onboardingStep,
      locale: member.locale,
      talentId: member.talentProfile?.id ?? null,
      companyId: company?.id ?? null,
      companyVerified: company?.verificationStatus === "VERIFIED",
      companyRole: membership?.role ?? null,
      companySeatLocked: seatLocked,
      isMinor: member.talentProfile?.isMinor ?? false,
      mfaEnabled: mfaMethodOf(member) !== null,
      mfaMethod: mfaMethodOf(member),
      clientKind: live.clientKind,
      familyExpiresAt: live.expiresAt.getTime(),
    };
  }

  private async familiesOf(memberId: string): Promise<string[]> {
    const rows = await this.db.refreshToken.findMany({
      where: { memberId, expiresAt: { gt: new Date(Date.now() - 86_400_000) } },
      select: { family: true },
      distinct: ["family"],
    });
    return rows.map((row) => row.family);
  }

  /**
   * Drops cached snapshots so the next request reloads member state (role,
   * status, verification, onboarding). Sessions themselves stay valid.
   */
  async refreshMember(memberId: string): Promise<void> {
    const owner = await this.db.companyProfile.findUnique({
      where: { memberId },
      select: {
        members: {
          where: { role: "MEMBER", status: { not: "REMOVED" } },
          select: { memberId: true },
        },
      },
    });
    const ids = [
      memberId,
      ...(owner?.members.map((row) => row.memberId) ?? []),
    ];
    const families = await Promise.all(ids.map((id) => this.familiesOf(id)));
    await this.drop(families.flat());
    await Promise.all(
      (owner?.members ?? []).map((row) =>
        this.disconnectMember(row.memberId, true),
      ),
    );
  }

  /** After revoking sessions in the DB: drop snapshots and disconnect sockets. */
  async revokeMember(memberId: string): Promise<void> {
    await this.refreshMember(memberId);
    await this.disconnectMember(memberId);
  }

  async refreshWorkspace(memberId: string): Promise<void> {
    await this.refreshMember(memberId);
    await this.disconnectMember(memberId, true);
  }

  private async disconnectMember(
    memberId: string,
    workspaceChanged = false,
  ): Promise<void> {
    await this.redis
      .publish(CHANNELS.sessionRevoked, {
        memberId,
        workspaceChanged,
      } satisfies SessionRevokedMessage)
      .catch(() => undefined);
  }

  /**
   * 2FA or email change: every session except the caller's ends (D10). The
   * database rows are revoked by the caller in its transaction; this drops
   * snapshots and disconnects the other sockets.
   */
  async revokeOthers(memberId: string, keepSid: string): Promise<void> {
    const others = (await this.familiesOf(memberId)).filter(
      (sid) => sid !== keepSid,
    );
    await this.drop(others);
    await Promise.all(
      others.map((sid) =>
        this.redis
          .publish(CHANNELS.sessionRevoked, {
            memberId,
            sid,
          } satisfies SessionRevokedMessage)
          .catch(() => undefined),
      ),
    );
  }

  async revokeFamily(memberId: string, sid: string): Promise<void> {
    await this.drop([sid]);
    await this.redis
      .publish(CHANNELS.sessionRevoked, {
        memberId,
        sid,
      } satisfies SessionRevokedMessage)
      .catch(() => undefined);
  }

  /** Records activity at most once per 5 minutes per member and client (Redis debounce). */
  async touch(
    memberId: string,
    talentId: string | null,
    client: ClientKind,
  ): Promise<void> {
    try {
      const first = await this.redis.cache.set(
        this.redis.key("seen", memberId, client),
        "1",
        "EX",
        300,
        "NX",
      );
      if (first !== "OK") return;
      const now = new Date();
      await this.db.member.update({
        where: { id: memberId },
        data: { lastSeenAt: now },
      });
      await this.db.$executeRaw`
        INSERT INTO member_activity_days (member_id, day, client)
        VALUES (${memberId}::uuid, (now() AT TIME ZONE 'Asia/Kolkata')::date, ${client}::"ClientKind")
        ON CONFLICT DO NOTHING`;
      if (talentId) {
        await this.db.talentProfile.update({
          where: { id: talentId },
          data: { lastActiveAt: now },
        });
      }
    } catch {
      // Activity tracking is best-effort.
    }
  }
}
