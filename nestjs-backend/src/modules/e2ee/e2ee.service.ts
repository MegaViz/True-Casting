/**
 * E2EE Delivery Service for company ↔ talent chat (MLS, RFC 9420; ADR 0008).
 * The server stores and routes public material only: device credentials,
 * one-time key packages, commits and welcomes, and ciphertext. It orders
 * commits (exactly one per epoch, first writer wins) and never holds a key.
 * Never log or label metrics with payloads, credentials or key packages.
 */
import { Injectable } from "@nestjs/common";
import type { ChatThread } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import { DomainError } from "../../core/errors/domain-error";
import { metrics } from "../../core/observability/metrics";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { RateLimiterService } from "../../core/rate-limit/rate-limiter.service";
import {
  deviceRoom,
  memberRoom,
  RealtimeService,
} from "../../core/realtime/realtime.service";
import { ChatService } from "../chat/chat.service";
import {
  activeCompanyMembership,
  CompanyDirectoryService,
} from "../company/company-directory.service";
import type {
  ClaimDto,
  CommitDto,
  InboxQuery,
  RegisterDeviceDto,
} from "./dto/e2ee.dto";

/** Unclaimed key packages a device may hold; refill is requested below LOW_WATER. */
export const KEY_PACKAGE_POOL_MAX = 100;
export const KEY_PACKAGE_LOW_WATER = 5;

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

@Injectable()
export class E2eeService {
  constructor(
    private readonly db: PrismaService,
    private readonly chat: ChatService,
    private readonly directory: CompanyDirectoryService,
    private readonly realtime: RealtimeService,
    private readonly limiter: RateLimiterService,
    private readonly flags: FeatureFlagsService,
  ) {}

  private async limit(
    name: "e2eeWrite" | "e2eeClaim" | "e2eeCommit",
    memberId: string,
  ): Promise<void> {
    const result = await this.limiter.consume(name, memberId);
    if (!result.allowed)
      throw new DomainError("RATE_LIMITED", {
        retryAfterSeconds: Math.ceil(result.retryAfterMs / 1000),
      });
  }

  // ------------------------------------------------------------------ devices

  /** Device row id for the gateway's `device:{id}` room; undefined when unknown or revoked. */
  async activeDeviceId(
    memberId: string,
    deviceId: string,
  ): Promise<string | undefined> {
    const device = await this.db.e2eeDevice.findUnique({
      where: { memberId_deviceId: { memberId, deviceId } },
      select: { id: true, revokedAt: true },
    });
    if (!device || device.revokedAt) return undefined;
    await this.db.e2eeDevice
      .update({ where: { id: device.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
    return device.id;
  }

  private async ownDevice(user: Pick<AuthUser, "id">, deviceId: string) {
    const device = await this.db.e2eeDevice.findUnique({
      where: { memberId_deviceId: { memberId: user.id, deviceId } },
    });
    if (!device || device.revokedAt)
      throw new DomainError("E2EE_DEVICE_UNKNOWN");
    return device;
  }

  async register(user: AuthUser, deviceId: string, input: RegisterDeviceDto) {
    await this.limit("e2eeWrite", user.id);
    const credential = Buffer.from(input.credential, "base64");
    const existing = await this.db.e2eeDevice.findUnique({
      where: { memberId_deviceId: { memberId: user.id, deviceId } },
    });
    // A new credential means new keys: old key packages can no longer be used.
    const rotated =
      !existing || !credential.equals(Buffer.from(existing.credential));
    const device = await runInTransaction(async (tx) => {
      const row = await tx.e2eeDevice.upsert({
        where: { memberId_deviceId: { memberId: user.id, deviceId } },
        create: {
          memberId: user.id,
          deviceId,
          platform: input.platform,
          credential,
          sessionFamily: user.sid,
        },
        update: {
          platform: input.platform,
          credential,
          sessionFamily: user.sid,
          revokedAt: null,
          lastSeenAt: new Date(),
        },
      });
      if (rotated && existing)
        await tx.e2eeKeyPackage.deleteMany({
          where: { e2eeDeviceId: row.id, claimedAt: null },
        });
      return row;
    });
    if (rotated || existing?.revokedAt) await this.announceDevices(user.id);
    return this.deviceDto(device);
  }

  async listOwn(user: AuthUser) {
    const devices = await this.db.e2eeDevice.findMany({
      where: { memberId: user.id, revokedAt: null },
      orderBy: { lastSeenAt: "desc" },
    });
    const live = await this.liveFamilies(devices.map((d) => d.sessionFamily));
    return devices
      .filter((device) => live.has(device.sessionFamily))
      .map((device) => this.deviceDto(device));
  }

  async revoke(user: AuthUser, deviceId: string) {
    const device = await this.ownDevice(user, deviceId);
    await runInTransaction(async (tx) => {
      await tx.e2eeDevice.update({
        where: { id: device.id },
        data: { revokedAt: new Date() },
      });
      await tx.e2eeKeyPackage.deleteMany({
        where: { e2eeDeviceId: device.id },
      });
      await tx.e2eeHandshake.deleteMany({
        where: { targetDeviceId: device.id },
      });
    });
    await this.announceDevices(user.id);
    return { id: device.id, revoked: true };
  }

  private deviceDto(device: {
    id: string;
    deviceId: string;
    platform: string;
    createdAt: Date;
    lastSeenAt: Date;
  }) {
    return {
      id: device.id,
      deviceId: device.deviceId,
      platform: device.platform,
      createdAt: device.createdAt,
      lastSeenAt: device.lastSeenAt,
    };
  }

  /** Session families with an unrevoked, unexpired refresh token. */
  private async liveFamilies(families: string[]): Promise<Set<string>> {
    if (families.length === 0) return new Set();
    const rows = await this.db.refreshToken.findMany({
      where: {
        family: { in: [...new Set(families)] },
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { family: true },
      distinct: ["family"],
    });
    return new Set(rows.map((row) => row.family));
  }

  /** Devices that count: unrevoked and their session still alive (sign-out revokes the device, Q-X7). */
  private async activeDevicesOf(memberIds: string[]) {
    const devices = await this.db.e2eeDevice.findMany({
      where: { memberId: { in: memberIds }, revokedAt: null },
      orderBy: { createdAt: "asc" },
    });
    const live = await this.liveFamilies(devices.map((d) => d.sessionFamily));
    return devices.filter((device) => live.has(device.sessionFamily));
  }

  private async participants(thread: ChatThread): Promise<string[]> {
    return [
      thread.talentMemberId,
      ...(await this.directory.activeMemberIds(thread.companyId)),
    ];
  }

  /** Tells everyone sharing an encrypted thread with the member to re-sync group membership. */
  async announceDevices(memberId: string): Promise<void> {
    const memberships = await this.db.companyMember.findMany({
      where: { memberId, ...activeCompanyMembership },
      select: { companyId: true },
    });
    const threads = await this.db.chatThread.findMany({
      where: {
        encryption: "MLS",
        status: "OPEN",
        OR: [
          { talentMemberId: memberId },
          ...(memberships.length
            ? [{ companyId: { in: memberships.map((m) => m.companyId) } }]
            : []),
        ],
      },
      take: 500,
    });
    const notified = new Set<string>();
    for (const thread of threads)
      for (const peer of await this.participants(thread)) {
        const key = `${peer}:${thread.id}`;
        if (notified.has(key)) continue;
        notified.add(key);
        this.realtime.emitToMember(peer, "e2ee.devices.changed", {
          threadId: thread.id,
        });
      }
  }

  // ------------------------------------------------------------- key packages

  async uploadKeyPackages(
    user: AuthUser,
    deviceId: string,
    keyPackages: string[],
  ) {
    await this.limit("e2eeWrite", user.id);
    const device = await this.ownDevice(user, deviceId);
    const available = await this.db.e2eeKeyPackage.count({
      where: { e2eeDeviceId: device.id, claimedAt: null },
    });
    const room = Math.max(0, KEY_PACKAGE_POOL_MAX - available);
    const accepted = keyPackages.slice(0, room);
    if (accepted.length > 0)
      await this.db.e2eeKeyPackage.createMany({
        data: accepted.map((keyPackage) => ({
          e2eeDeviceId: device.id,
          keyPackage: Buffer.from(keyPackage, "base64"),
        })),
      });
    return {
      accepted: accepted.length,
      available: available + accepted.length,
    };
  }

  async keyPackageCount(user: AuthUser, deviceId: string) {
    const device = await this.ownDevice(user, deviceId);
    return {
      available: await this.db.e2eeKeyPackage.count({
        where: { e2eeDeviceId: device.id, claimedAt: null },
      }),
      low: KEY_PACKAGE_LOW_WATER,
    };
  }

  /**
   * Hands out one unused key package per target device of the thread's
   * participants (SKIP LOCKED: two claimers never get the same package).
   */
  async claim(user: AuthUser, input: ClaimDto) {
    await this.limit("e2eeClaim", user.id);
    const thread = await this.chat.participantThread(user, input.threadId);
    const allowed = new Set(
      (await this.activeDevicesOf(await this.participants(thread))).map(
        (d) => d.id,
      ),
    );
    const items: { deviceId: string; keyPackage: string | null }[] = [];
    for (const deviceId of new Set(input.deviceIds)) {
      if (!allowed.has(deviceId)) {
        items.push({ deviceId, keyPackage: null });
        continue;
      }
      const [row] = await this.db.$queryRaw<
        { key_package: Uint8Array; remaining: number }[]
      >`
        WITH picked AS (
          SELECT id FROM e2ee_key_packages
           WHERE e2ee_device_id = ${deviceId}::uuid AND claimed_at IS NULL
           ORDER BY created_at
           LIMIT 1
           FOR UPDATE SKIP LOCKED)
        UPDATE e2ee_key_packages k SET claimed_at = now()
          FROM picked WHERE k.id = picked.id
        RETURNING k.key_package,
          (SELECT count(*)::int - 1 FROM e2ee_key_packages
            WHERE e2ee_device_id = ${deviceId}::uuid AND claimed_at IS NULL) AS remaining`;
      items.push({
        deviceId,
        keyPackage: row ? b64(row.key_package) : null,
      });
      if (!row || row.remaining < KEY_PACKAGE_LOW_WATER)
        this.realtime.emitToRoom(deviceRoom(deviceId), "e2ee.keypackages.low", {
          available: Math.max(0, row?.remaining ?? 0),
        });
    }
    return { items };
  }

  // ------------------------------------------------------------------ threads

  /** Encryption state and the devices that must be in the thread's group. */
  async threadDevices(user: AuthUser, threadId: string) {
    const thread = await this.chat.participantThread(user, threadId);
    const members = await this.participants(thread);
    const devices = await this.activeDevicesOf(members);
    const withDevice = new Set(devices.map((d) => d.memberId));
    const enabled = await this.flags.isEnabled("e2eeChat");
    return {
      threadId,
      encryption: thread.encryption,
      epoch: thread.e2eeEpoch.toString(),
      groupId: thread.e2eeGroupId,
      enabledAt: thread.e2eeEnabledAt,
      /** True when a device may create the group now (Q-X1 c: only after contacts are revealed). */
      canStart:
        enabled &&
        thread.encryption === "NONE" &&
        thread.status === "OPEN" &&
        thread.contactsRevealedAt !== null &&
        members.every((memberId) => withDevice.has(memberId)),
      members: members.map((memberId) => ({
        memberId,
        side: memberId === thread.talentMemberId ? "TALENT" : "COMPANY",
        hasDevice: withDevice.has(memberId),
      })),
      devices: devices.map((device) => ({
        id: device.id,
        memberId: device.memberId,
        /** Client id: with memberId it forms the MLS credential identity. */
        deviceId: device.deviceId,
        platform: device.platform,
        credential: b64(device.credential),
      })),
    };
  }

  /**
   * Accepts one commit per epoch. The first commit (epoch 0) creates the
   * group and switches the thread to MLS for good (one-way, ADR 0008).
   */
  async commit(user: AuthUser, threadId: string, input: CommitDto) {
    await this.limit("e2eeCommit", user.id);
    const sender = await this.ownDevice(user, input.deviceId);
    const thread = await this.chat.participantThread(user, threadId);
    const members = await this.participants(thread);
    const devices = await this.activeDevicesOf(members);
    const active = new Set(devices.map((d) => d.id));
    if (!active.has(sender.id)) throw new DomainError("E2EE_DEVICE_UNKNOWN");
    for (const target of input.welcomeDeviceIds)
      if (!active.has(target))
        throw new DomainError("VALIDATION_ERROR", {
          field: "welcomeDeviceIds",
        });
    const creating = input.epoch === 0;
    if (creating) {
      if (!(await this.flags.isEnabled("e2eeChat")))
        throw new DomainError("E2EE_NOT_ENABLED");
      const withDevice = new Set(devices.map((d) => d.memberId));
      if (
        !thread.contactsRevealedAt ||
        !members.every((memberId) => withDevice.has(memberId)) ||
        !input.welcome
      )
        throw new DomainError("E2EE_NOT_READY");
    } else if (!input.commit) {
      throw new DomainError("VALIDATION_ERROR", { field: "commit" });
    }

    const welcomeTargets = new Set(input.welcomeDeviceIds);
    const result = await runInTransaction(async (tx) => {
      const [row] = await tx.$queryRaw<
        { e2ee_epoch: bigint; encryption: string; status: string }[]
      >`SELECT e2ee_epoch, encryption::text, status::text
          FROM chat_threads WHERE id = ${threadId}::uuid FOR UPDATE`;
      if (!row) throw new DomainError("THREAD_NOT_FOUND");
      if (row.status !== "OPEN") throw new DomainError("THREAD_CLOSED");
      if (
        row.e2ee_epoch !== BigInt(input.epoch) ||
        (creating && row.encryption !== "NONE")
      ) {
        metrics.e2eeCommitConflicts.inc();
        throw new DomainError("E2EE_EPOCH_CONFLICT", {
          epoch: row.e2ee_epoch.toString(),
        });
      }
      const epoch = row.e2ee_epoch + 1n;
      await tx.chatThread.update({
        where: { id: threadId },
        data: {
          e2eeEpoch: epoch,
          ...(creating
            ? {
                encryption: "MLS",
                e2eeGroupId: input.groupId,
                e2eeEnabledAt: new Date(),
              }
            : {}),
        },
      });
      const rows = [
        ...(input.commit
          ? devices
              .filter((d) => d.id !== sender.id && !welcomeTargets.has(d.id))
              .map((d) => ({
                targetDeviceId: d.id,
                kind: "COMMIT" as const,
                payload: Buffer.from(input.commit as string, "base64"),
              }))
          : []),
        ...[...welcomeTargets].map((targetDeviceId) => ({
          targetDeviceId,
          kind: "WELCOME" as const,
          payload: Buffer.from(input.welcome as string, "base64"),
        })),
      ];
      if (rows.length > 0)
        await tx.e2eeHandshake.createMany({
          data: rows.map((r) => ({
            ...r,
            threadId,
            epoch,
            senderDeviceId: sender.id,
          })),
        });
      return { epoch, targets: rows.map((r) => r.targetDeviceId) };
    });
    for (const target of new Set(result.targets))
      this.realtime.emitToRoom(deviceRoom(target), "e2ee.handshake", {
        threadId,
        epoch: result.epoch.toString(),
      });
    this.realtime.emitToThread(threadId, "thread.updated", {
      threadId,
      encryption: "MLS",
      e2eeEpoch: result.epoch.toString(),
    });
    if (creating)
      for (const memberId of members)
        this.realtime.emitToRoom(memberRoom(memberId), "thread.updated", {
          threadId,
          encryption: "MLS",
        });
    return { threadId, epoch: result.epoch.toString() };
  }

  // ------------------------------------------------------------------ inbox

  async inbox(user: AuthUser, query: InboxQuery) {
    const device = await this.ownDevice(user, query.deviceId);
    const rows = await this.db.e2eeHandshake.findMany({
      where: {
        targetDeviceId: device.id,
        ackedAt: null,
        id: { gt: BigInt(query.after) },
      },
      orderBy: { id: "asc" },
      take: query.limit,
    });
    return {
      items: rows.map((row) => ({
        id: row.id.toString(),
        threadId: row.threadId,
        kind: row.kind,
        epoch: row.epoch.toString(),
        payload: b64(row.payload),
        createdAt: row.createdAt,
      })),
      hasMore: rows.length === query.limit,
    };
  }

  async ack(user: AuthUser, deviceId: string, upToId: number) {
    const device = await this.ownDevice(user, deviceId);
    const updated = await this.db.e2eeHandshake.updateMany({
      where: {
        targetDeviceId: device.id,
        ackedAt: null,
        id: { lte: BigInt(upToId) },
      },
      data: { ackedAt: new Date() },
    });
    return { acked: updated.count };
  }

  // ------------------------------------------------------------------ backup

  async getBackup(user: AuthUser) {
    const row = await this.db.e2eeBackup.findUnique({
      where: { memberId: user.id },
    });
    return row
      ? { version: row.version, blob: b64(row.blob), updatedAt: row.updatedAt }
      : null;
  }

  async putBackup(user: AuthUser, version: number, blob: string) {
    await this.limit("e2eeWrite", user.id);
    const data = { version, blob: Buffer.from(blob, "base64") };
    const row = await this.db.e2eeBackup.upsert({
      where: { memberId: user.id },
      create: { memberId: user.id, ...data },
      update: data,
    });
    return { version: row.version, updatedAt: row.updatedAt };
  }

  async deleteBackup(user: AuthUser) {
    await this.db.e2eeBackup.deleteMany({ where: { memberId: user.id } });
    return { deleted: true };
  }

  // ------------------------------------------------------------------ maintenance

  /** Daily: acked handshakes after a day, stale ones after 30, claimed packages after 7. */
  async cleanup(now = new Date()): Promise<Record<string, number>> {
    const day = 86_400_000;
    const [acked, stale, claimed] = await Promise.all([
      this.db.e2eeHandshake.deleteMany({
        where: { ackedAt: { lt: new Date(now.getTime() - day) } },
      }),
      this.db.e2eeHandshake.deleteMany({
        where: { createdAt: { lt: new Date(now.getTime() - 30 * day) } },
      }),
      this.db.e2eeKeyPackage.deleteMany({
        where: { claimedAt: { lt: new Date(now.getTime() - 7 * day) } },
      }),
    ]);
    return {
      ackedHandshakes: acked.count,
      staleHandshakes: stale.count,
      claimedKeyPackages: claimed.count,
    };
  }
}
