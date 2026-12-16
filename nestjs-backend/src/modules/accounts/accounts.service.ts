/**
 * Account endpoints that span profiles: /me, onboarding status, devices,
 * consents, deletion (7-day grace) and data export requests.
 */
import { Injectable } from "@nestjs/common";
import type { Member } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { SessionService } from "../../core/session/session.service";
import { publicMember } from "../../shared/utils/auth-session.util";
import { CompanyService } from "../company/company.service";
import { MemberStateService } from "../members/member-state.service";
import { TalentService } from "../talent/talent.service";
import { mfaMethodOf } from "../auth/mfa/mfa.rules";
import { ConsentsService } from "./consents.service";
import type { ConsentDto, DeviceDto, PatchMeDto } from "./dto/accounts.dto";

export const DELETION_GRACE_DAYS = 7;

@Injectable()
export class AccountsService {
  constructor(
    private readonly db: PrismaService,
    private readonly talent: TalentService,
    private readonly company: CompanyService,
    private readonly members: MemberStateService,
    private readonly consents: ConsentsService,
    private readonly flags: FeatureFlagsService,
    private readonly outbox: OutboxWriter,
    private readonly sessions: SessionService,
  ) {}

  private async member(memberId: string): Promise<Member> {
    const member = await this.db.member.findUnique({ where: { id: memberId } });
    if (!member) throw new DomainError("SESSION_INVALID");
    return member;
  }

  async onboarding(user: AuthUser) {
    if (user.companyRole === "MEMBER")
      return {
        step: "DONE" as const,
        completedSteps: ["DONE" as const],
        missing: [],
      };
    if (user.talentId) return this.talent.onboardingStatus(user.talentId);
    if (user.companyId) return this.company.onboardingStatus(user.companyId);
    return {
      step: "DONE" as const,
      completedSteps: ["DONE" as const],
      missing: [],
    };
  }

  async me(user: AuthUser) {
    const [member, onboarding, flags, deletion] = await Promise.all([
      this.member(user.id),
      this.onboarding(user),
      this.flags.all(),
      this.db.accountDeletionRequest.findUnique({
        where: { memberId: user.id },
      }),
    ]);
    const profile = user.talentId
      ? { type: "TALENT" as const, id: user.talentId, isMinor: user.isMinor }
      : user.companyId
        ? {
            type: "COMPANY" as const,
            id: user.companyId,
            verified: user.companyVerified,
          }
        : null;
    return {
      user: publicMember(member),
      profile,
      onboarding,
      featureFlags: flags,
      companyRole: user.companyRole,
      companySeatLocked: user.companySeatLocked,
      /** Read receipts and "online" shared in chat (null in the column means the default). */
      chatActivityVisible: member.chatActivityVisible ?? !user.isMinor,
      /** What account deletion asks this member to confirm with. */
      deletionFactor: mfaMethodOf(member)
        ? ("REAUTH" as const)
        : member.phoneE164
          ? ("PHONE" as const)
          : member.passwordHash
            ? ("PASSWORD" as const)
            : ("GOOGLE" as const),
      deletion:
        deletion && !deletion.cancelledAt && !deletion.completedAt
          ? {
              requestedAt: deletion.requestedAt,
              scheduledFor: deletion.scheduledFor,
            }
          : null,
    };
  }

  async patchMe(user: AuthUser, input: PatchMeDto) {
    return publicMember(await this.members.updateProfile(user.id, input));
  }

  async upsertDevice(user: AuthUser, deviceId: string, input: DeviceDto) {
    return runInTransaction(async (tx) => {
      if (input.pushToken) {
        // A token moving to another account/device is reassigned, never shared.
        await tx.device.updateMany({
          where: {
            pushToken: input.pushToken,
            NOT: { memberId: user.id, deviceId },
          },
          data: { pushToken: null },
        });
      }
      const data = {
        platform: input.platform,
        appVersion: input.appVersion ?? null,
        locale: input.locale ?? null,
        ...(input.pushToken !== undefined
          ? { pushToken: input.pushToken }
          : {}),
        lastActiveAt: new Date(),
        revokedAt: null,
      };
      const device = await tx.device.upsert({
        where: { memberId_deviceId: { memberId: user.id, deviceId } },
        create: { memberId: user.id, deviceId, ...data },
        update: data,
      });
      return {
        deviceId: device.deviceId,
        platform: device.platform,
        appVersion: device.appVersion,
        locale: device.locale,
        pushRegistered: device.pushToken !== null,
        lastActiveAt: device.lastActiveAt,
      };
    });
  }

  async removeDevice(user: AuthUser, deviceId: string): Promise<void> {
    const result = await this.db.device.updateMany({
      where: { memberId: user.id, deviceId, revokedAt: null },
      data: { revokedAt: new Date(), pushToken: null },
    });
    if (result.count === 0) throw new DomainError("NOT_FOUND");
  }

  async recordConsent(
    user: AuthUser,
    input: ConsentDto,
    meta: { ip?: string; userAgent?: string },
  ) {
    if (
      input.granted &&
      input.kind === "WHATSAPP_OPT_IN" &&
      !(await this.member(user.id)).phoneE164
    )
      throw new DomainError("VALIDATION_ERROR", {
        kind: "WhatsApp needs a phone number on your account",
      });
    if (input.granted)
      await this.consents.record(
        this.db,
        user.id,
        input.kind,
        input.version,
        meta,
      );
    else await this.consents.revoke(user.id, input.kind);
    return this.consents.history(user.id);
  }

  consentHistory(user: AuthUser) {
    return this.consents.history(user.id);
  }

  /**
   * Schedules deletion after re-confirmation (checked by the caller): status
   * PENDING_DELETION, every session revoked, executed after the grace period.
   */
  async requestDeletion(user: AuthUser) {
    const scheduledFor = new Date(
      Date.now() + DELETION_GRACE_DAYS * 86_400_000,
    );
    await runInTransaction(async (tx) => {
      await tx.accountDeletionRequest.upsert({
        where: { memberId: user.id },
        create: { memberId: user.id, scheduledFor },
        update: {
          requestedAt: new Date(),
          scheduledFor,
          cancelledAt: null,
          completedAt: null,
        },
      });
      await tx.member.update({
        where: { id: user.id },
        data: {
          status: "PENDING_DELETION",
          statusChangedAt: new Date(),
          statusReason: "Deletion requested by the member",
          sessionVersion: { increment: 1 },
        },
      });
      await tx.refreshToken.updateMany({
        where: { memberId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.outbox.add(tx, {
        type: "account.deletion_requested",
        aggregateType: "member",
        aggregateId: user.id,
        notify: [
          {
            memberId: user.id,
            type: "account.deletion_scheduled",
            params: { date: scheduledFor.toISOString().slice(0, 10) },
          },
        ],
      });
    });
    await this.sessions.revokeMember(user.id);
    return { scheduledFor };
  }

  async cancelDeletion(user: AuthUser) {
    await runInTransaction(async (tx) => {
      const pending = await tx.accountDeletionRequest.updateMany({
        where: { memberId: user.id, cancelledAt: null, completedAt: null },
        data: { cancelledAt: new Date() },
      });
      if (pending.count === 0)
        throw new DomainError(
          "NOT_FOUND",
          undefined,
          "No deletion is scheduled",
        );
      await tx.member.updateMany({
        where: { id: user.id, status: "PENDING_DELETION" },
        data: {
          status: "ACTIVE",
          statusChangedAt: new Date(),
          statusReason: null,
        },
      });
    });
    await this.sessions.refreshMember(user.id);
    return { cancelled: true };
  }

  async requestExport(user: AuthUser) {
    await runInTransaction(async (tx) => {
      await this.outbox.add(tx, {
        type: "account.export_requested",
        aggregateType: "member",
        aggregateId: user.id,
        payload: { memberId: user.id },
      });
    });
    return { queued: true };
  }
}
