/**
 * Company verification (GSTIN + documents), talent KYC (masked Aadhaar / PAN
 * through the `manual` KycVerifier) and guardian consent for minors.
 * All decisions are manual in Phase 1 and made through the admin API.
 */
import { Inject, Injectable, Optional } from "@nestjs/common";
import type { KycSubmission, ReviewStatus } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  IDENTITY_VALIDATOR,
  type IdentityFormatValidator,
  KYC_VERIFIER,
  type KycVerifier,
} from "../../core/adapters/adapters";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { hmac } from "../../core/crypto/hmac";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import {
  ADMIN_QUEUE_ROOM,
  RealtimeService,
} from "../../core/realtime/realtime.service";
import { SessionService } from "../../core/session/session.service";
import { normaliseId } from "../../integrations/identity-local";
import { label } from "../../core/i18n/i18n.service";
import { ConsentsService } from "../accounts/consents.service";
import { staffWithPermission } from "../admin/staff-directory";
import { PricingService } from "../catalog/pricing.service";
import { CompanyDirectoryService } from "../company/company-directory.service";
import { CompanyService } from "../company/company.service";
import { CreditsService } from "../credits/credits.service";
import { MediaService } from "../media/media.service";
import {
  DEEP_LINKS,
  type NotificationType,
  notify,
} from "../notifications/notification-types";
import { TalentService } from "../talent/talent.service";
import type {
  CompanyVerificationDto,
  GuardianConsentDto,
  KycSubmissionDto,
  VerificationType,
} from "./dto/verification.dto";

import { renderConsentPdf } from "./consent-pdf";

const kycDto = (row: KycSubmission) => ({
  id: row.id,
  subject: row.subject,
  docType: row.docType,
  idLast4: row.idLast4,
  status: row.status,
  reason: row.reason,
  submittedAt: row.createdAt,
  reviewedAt: row.reviewedAt,
});

@Injectable()
export class VerificationService {
  constructor(
    private readonly db: PrismaService,
    private readonly company: CompanyService,
    private readonly directory: CompanyDirectoryService,
    private readonly talent: TalentService,
    private readonly credits: CreditsService,
    private readonly pricing: PricingService,
    private readonly media: MediaService,
    private readonly consents: ConsentsService,
    private readonly outbox: OutboxWriter,
    private readonly audit: AuditWriter,
    private readonly sessions: SessionService,
    @Inject(IDENTITY_VALIDATOR)
    private readonly identity: IdentityFormatValidator,
    @Inject(KYC_VERIFIER) private readonly kyc: KycVerifier,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  /** One in-app alert per staff member who reviews verifications. */
  private async staffNotices(
    tx: Tx,
    type: NotificationType,
    params: Record<string, string>,
    link: string,
  ) {
    const staff = await staffWithPermission(tx, "verifications.review");
    return staff.map((memberId) => notify(memberId, type, params, link));
  }

  // ------------------------------------------------------------------ company

  async submitCompany(user: AuthUser, input: CompanyVerificationDto) {
    const companyId = user.companyId as string;
    if (input.gstin && !this.identity.isValidGstin(input.gstin))
      throw new DomainError("GSTIN_INVALID");
    const company = await this.company.byId(companyId);
    if (!company) throw new DomainError("PROFILE_NOT_FOUND");
    if (company.verificationStatus === "VERIFIED")
      throw new DomainError("ALREADY_VERIFIED");
    await this.media.assertUsable(
      await this.directory.activeMemberIds(companyId),
      input.documentMediaIds,
      ["VERIFICATION_DOC"],
    );

    const row = await runInTransaction(async (tx) => {
      const created = await tx.companyVerification.create({
        data: {
          companyId,
          gstin: input.gstin ?? null,
          documentMediaIds: input.documentMediaIds,
        },
      });
      await this.company.setVerification(tx, companyId, {
        status: "UNDER_REVIEW",
        gstin: input.gstin,
      });
      await this.outbox.add(tx, {
        type: "company.verification_submitted",
        aggregateType: "company",
        aggregateId: companyId,
        payload: { verificationId: created.id },
        notify: await this.staffNotices(
          tx,
          "admin.company_verification",
          { companyName: company.companyName },
          DEEP_LINKS.adminQueue("companies"),
        ),
      });
      return created;
    });
    await this.sessions.refreshMember(user.id);
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "verifications",
    });
    return {
      id: row.id,
      status: row.status,
      gstin: row.gstin,
      submittedAt: row.submittedAt,
    };
  }

  async companyStatus(user: AuthUser) {
    const companyId = user.companyId as string;
    const [company, latest] = await Promise.all([
      this.company.byId(companyId),
      this.db.companyVerification.findFirst({
        where: { companyId },
        orderBy: { submittedAt: "desc" },
      }),
    ]);
    return {
      status: company?.verificationStatus ?? "NOT_SUBMITTED",
      verifiedAt: company?.verifiedAt ?? null,
      latest: latest
        ? {
            id: latest.id,
            status: latest.status,
            gstin: latest.gstin,
            reason: latest.status === "REJECTED" ? latest.reason : null,
            submittedAt: latest.submittedAt,
            reviewedAt: latest.reviewedAt,
          }
        : null,
    };
  }

  /** Idempotent: approving an already verified request returns it unchanged (credits granted once). */
  async approveCompany(
    actor: AuditActor & { user: AuthUser },
    verificationId: string,
  ) {
    const signupCredits = (await this.pricing.settings()).signupFreeCredits;
    const result = await runInTransaction(async (tx) => {
      const row = await tx.companyVerification.findUnique({
        where: { id: verificationId },
      });
      if (!row) throw new DomainError("NOT_FOUND");
      if (row.status === "VERIFIED")
        return { row, memberId: null as string | null };
      const claimed = await tx.companyVerification.updateMany({
        where: { id: verificationId, status: "UNDER_REVIEW" },
        data: {
          status: "VERIFIED",
          reviewedBy: actor.user.id,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count !== 1) throw new DomainError("INVALID_TRANSITION");
      const company = await this.company.setVerification(tx, row.companyId, {
        status: "VERIFIED",
        gstin: row.gstin ?? undefined,
        signupGranted: signupCredits > 0,
      });
      let grant: { applied: boolean; balance: number } | null = null;
      if (signupCredits > 0) {
        await this.credits.createWallet(tx, row.companyId);
        grant = await this.credits.move(tx, {
          companyId: row.companyId,
          delta: signupCredits,
          reason: "SIGNUP_GRANT",
          refType: "COMPANY",
          refId: row.companyId,
          actorMemberId: actor.user.id,
          note: "Sign-up credits on verification",
        });
      }
      await this.audit.write(tx, actor, {
        action: "verification.company.approve",
        entityType: "company_verification",
        entityId: verificationId,
        before: { status: row.status },
        after: {
          status: "VERIFIED",
          creditsGranted: grant?.applied ? signupCredits : 0,
        },
      });
      await this.outbox.add(tx, {
        type: "company.verification_decided",
        aggregateType: "company",
        aggregateId: row.companyId,
        payload: { verificationId, status: "VERIFIED" },
        notify: [
          notify(
            company.memberId,
            "company.verified",
            { credits: grant?.applied ? signupCredits : 0 },
            DEEP_LINKS.verification(),
          ),
        ],
      });
      return {
        row: await tx.companyVerification.findUniqueOrThrow({
          where: { id: verificationId },
        }),
        memberId: company.memberId,
      };
    });
    if (result.memberId) await this.sessions.refreshMember(result.memberId);
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "verifications",
    });
    return {
      id: result.row.id,
      status: result.row.status,
      reviewedAt: result.row.reviewedAt,
    };
  }

  async rejectCompany(
    actor: AuditActor & { user: AuthUser },
    verificationId: string,
    reason: string,
  ) {
    const result = await runInTransaction(async (tx) => {
      const row = await tx.companyVerification.findUnique({
        where: { id: verificationId },
      });
      if (!row) throw new DomainError("NOT_FOUND");
      const claimed = await tx.companyVerification.updateMany({
        where: { id: verificationId, status: "UNDER_REVIEW" },
        data: {
          status: "REJECTED",
          reason,
          reviewedBy: actor.user.id,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count !== 1) throw new DomainError("INVALID_TRANSITION");
      const company = await this.company.setVerification(tx, row.companyId, {
        status: "REJECTED",
      });
      await this.audit.write(tx, actor, {
        action: "verification.company.reject",
        entityType: "company_verification",
        entityId: verificationId,
        before: { status: row.status },
        after: { status: "REJECTED" },
        reason,
      });
      await this.outbox.add(tx, {
        type: "company.verification_decided",
        aggregateType: "company",
        aggregateId: row.companyId,
        payload: { verificationId, status: "REJECTED" },
        notify: [
          notify(
            company.memberId,
            "company.rejected",
            { reason },
            DEEP_LINKS.verification(),
          ),
        ],
      });
      return company.memberId;
    });
    await this.sessions.refreshMember(result);
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "verifications",
    });
    return { id: verificationId, status: "REJECTED" as const, reason };
  }

  // ------------------------------------------------------------------ KYC

  private checkIdNumber(input: KycSubmissionDto): string | null {
    if (!input.idNumber || !input.idLast4) return null;
    const value = normaliseId(input.idNumber);
    const valid =
      input.docType === "PAN"
        ? this.identity.isValidPan(value)
        : input.docType === "PASSPORT"
          ? this.identity.isValidPassport(value)
          : this.identity.isValidAadhaar(value);
    if (!valid || !value.endsWith(input.idLast4.toUpperCase()))
      throw new DomainError("ID_NUMBER_INVALID");
    return hmac(`${input.docType}:${value}`, "kyc-id");
  }

  async submitKyc(user: AuthUser, input: KycSubmissionDto) {
    const talentId = user.talentId as string;
    const talent = await this.talent.byId(talentId);
    if (!talent) throw new DomainError("PROFILE_NOT_FOUND");
    const allowed = talent.isMinor ? ["GUARDIAN", "CHILD"] : ["SELF"];
    if (!allowed.includes(input.subject))
      throw new DomainError("VALIDATION_ERROR", {
        subject: `Allowed: ${allowed.join(", ")}`,
      });
    if (input.docType === "PAN" && input.subject === "CHILD") {
      throw new DomainError("VALIDATION_ERROR", {
        docType: "Use the child's masked Aadhaar",
      });
    }
    const idHash = this.checkIdNumber(input);
    await this.media.assertUsable(user.id, input.docMediaIds, ["KYC_DOC"]);
    if (input.selfieMediaId)
      await this.media.assertUsable(user.id, [input.selfieMediaId], ["SELFIE"]);

    const row = await runInTransaction(async (tx) => {
      const pending = await tx.kycSubmission.findFirst({
        where: { memberId: user.id, subject: input.subject, status: "PENDING" },
      });
      if (pending) throw new DomainError("KYC_ALREADY_PENDING");
      const created = await tx.kycSubmission.create({
        data: {
          memberId: user.id,
          subject: input.subject,
          docType: input.docType,
          idLast4: input.idLast4?.toUpperCase() ?? null,
          idHash,
          docMediaIds: input.docMediaIds,
          selfieMediaId: input.selfieMediaId ?? null,
          provider: this.kyc.provider,
        },
      });
      const check = await this.kyc.submit({
        submissionId: created.id,
        docType: input.docType,
        subject: input.subject,
      });
      if (check.providerRef)
        await tx.kycSubmission.update({
          where: { id: created.id },
          data: { providerRef: check.providerRef },
        });
      if (input.subject !== "GUARDIAN" && talent.kycStatus !== "APPROVED")
        await this.talent.setKycStatus(tx, talentId, "PENDING");
      await this.outbox.add(tx, {
        type: "kyc.submitted",
        aggregateType: "kyc",
        aggregateId: created.id,
        payload: { subject: input.subject },
        // A minor's IDs are reviewed with the guardian consent.
        notify: talent.isMinor
          ? []
          : await this.staffNotices(
              tx,
              "admin.kyc_submitted",
              { name: talent.displayName },
              DEEP_LINKS.adminQueue("kyc"),
            ),
      });
      return created;
    });
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "verifications",
    });
    return kycDto(row);
  }

  async mySubmissions(user: AuthUser) {
    const rows = await this.db.kycSubmission.findMany({
      where: { memberId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return rows.map(kycDto);
  }

  /** Audit row + outbox notification shared by every review decision. */
  private async recordDecision(
    tx: Tx,
    actor: AuditActor & { user: AuthUser },
    input: {
      action: string;
      entityType: string;
      entityId: string;
      from: string;
      to: string;
      reason?: string;
      event: "kyc.decided" | "guardian.decided";
      aggregateType: string;
      memberId: string;
      type: NotificationType;
      payload?: Record<string, unknown>;
    },
  ): Promise<void> {
    await this.audit.write(tx, actor, {
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      before: { status: input.from },
      after: { status: input.to },
      reason: input.reason,
    });
    await this.outbox.add(tx, {
      type: input.event,
      aggregateType: input.aggregateType,
      aggregateId: input.entityId,
      payload: { status: input.to, ...input.payload },
      notify: [
        notify(
          input.memberId,
          input.type,
          { reason: input.reason ?? null },
          DEEP_LINKS.profile(),
        ),
      ],
    });
  }

  async decideKyc(
    actor: AuditActor & { user: AuthUser },
    submissionId: string,
    decision: "APPROVED" | "REJECTED",
    reason?: string,
  ) {
    const approved = decision === "APPROVED";
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: review decision rules stay together in one transaction
    const result = await runInTransaction(async (tx) => {
      const row = await tx.kycSubmission.findUnique({
        where: { id: submissionId },
      });
      if (!row) throw new DomainError("NOT_FOUND");
      // Idempotent approval (double click).
      if (approved && row.status === "APPROVED") return kycDto(row);
      const claimed = await tx.kycSubmission.updateMany({
        where: { id: submissionId, status: "PENDING" },
        data: {
          status: decision,
          reason: reason ?? null,
          reviewedBy: actor.user.id,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count !== 1) throw new DomainError("INVALID_TRANSITION");
      const talentId =
        row.subject === "GUARDIAN"
          ? null
          : await this.talent.talentIdForMember(row.memberId);
      if (talentId) await this.talent.setKycStatus(tx, talentId, decision);
      await this.recordDecision(tx, actor, {
        action: `verification.kyc.${approved ? "approve" : "reject"}`,
        entityType: "kyc_submission",
        entityId: submissionId,
        from: row.status,
        to: decision,
        reason,
        event: "kyc.decided",
        aggregateType: "kyc",
        memberId: row.memberId,
        type: approved ? "kyc.approved" : "kyc.rejected",
        payload: { subject: row.subject },
      });
      return kycDto(
        await tx.kycSubmission.findUniqueOrThrow({
          where: { id: submissionId },
        }),
      );
    });
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "verifications",
    });
    return result;
  }

  // ------------------------------------------------------------------ guardian consent

  async submitGuardianConsent(
    user: AuthUser,
    input: GuardianConsentDto,
    meta: { ip?: string; userAgent?: string },
  ) {
    const talentId = user.talentId as string;
    const talent = await this.talent.byId(talentId);
    if (!talent?.isMinor) throw new DomainError("NOT_A_MINOR");
    const [guardianKyc, childKyc] = await Promise.all(
      (["GUARDIAN", "CHILD"] as const).map((subject) =>
        this.db.kycSubmission.findFirst({
          where: {
            memberId: user.id,
            subject,
            status: { in: ["PENDING", "APPROVED"] },
          },
          orderBy: { createdAt: "desc" },
        }),
      ),
    );
    if (!guardianKyc || !childKyc) {
      throw new DomainError("KYC_SUBMISSION_REQUIRED", {
        required: [!guardianKyc && "GUARDIAN", !childKyc && "CHILD"].filter(
          Boolean,
        ),
      });
    }
    await this.media.assertUsable(
      user.id,
      [input.relationshipProofMediaId],
      ["KYC_DOC"],
    );
    const data = {
      guardianName: input.guardianName,
      relationship: input.relationship,
      guardianKycId: guardianKyc.id,
      childKycId: childKyc.id,
      relationshipProofMediaId: input.relationshipProofMediaId,
      consentTextVersion: input.consentTextVersion,
      consentedAt: new Date(),
      status: "PENDING" as ReviewStatus,
      reviewedBy: null,
      reviewedAt: null,
      reason: null,
      archivedAt: null,
    };
    const row = await runInTransaction(async (tx) => {
      const existing = await tx.guardianConsent.findUnique({
        where: { talentId },
      });
      if (existing?.status === "APPROVED" && !existing.archivedAt)
        throw new DomainError("ALREADY_VERIFIED");
      const saved = await tx.guardianConsent.upsert({
        where: { talentId },
        create: { talentId, ...data },
        update: data,
      });
      // The guardian's submission completes the (required) KYC onboarding step.
      await this.talent.syncOnboarding(tx, talentId);
      await this.consents.record(
        tx,
        user.id,
        "GUARDIAN_CONSENT",
        String(input.consentTextVersion),
        meta,
      );
      await this.outbox.add(tx, {
        type: "guardian.submitted",
        aggregateType: "talent",
        aggregateId: talentId,
        notify: await this.staffNotices(
          tx,
          "admin.minor_submitted",
          { name: talent.displayName },
          DEEP_LINKS.adminQueue("minors"),
        ),
      });
      return saved;
    });
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "verifications",
    });
    return {
      talentId: row.talentId,
      status: row.status,
      consentedAt: row.consentedAt,
    };
  }

  private async assertGuardianKycApproved(
    tx: Tx,
    guardianKycId: string,
    childKycId: string,
  ): Promise<void> {
    const approved = await tx.kycSubmission.count({
      where: { id: { in: [guardianKycId, childKycId] }, status: "APPROVED" },
    });
    if (approved !== 2)
      throw new DomainError("KYC_SUBMISSION_REQUIRED", {
        required: ["GUARDIAN", "CHILD"],
        status: "approved",
      });
  }

  async decideGuardian(
    actor: AuditActor & { user: AuthUser },
    talentId: string,
    decision: "APPROVED" | "REJECTED",
    reason?: string,
  ) {
    const approved = decision === "APPROVED";
    const talent = await this.talent.byId(talentId);
    if (!talent) throw new DomainError("NOT_FOUND");
    await runInTransaction(async (tx) => {
      const row = await tx.guardianConsent.findUnique({ where: { talentId } });
      if (!row) throw new DomainError("NOT_FOUND");
      if (approved)
        await this.assertGuardianKycApproved(
          tx,
          row.guardianKycId,
          row.childKycId,
        );
      const claimed = await tx.guardianConsent.updateMany({
        where: { talentId, status: "PENDING" },
        data: {
          status: decision,
          reason: reason ?? null,
          reviewedBy: actor.user.id,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count !== 1) throw new DomainError("INVALID_TRANSITION");
      if (approved && talent.visibility === "HIDDEN_PENDING_CONSENT")
        await this.talent.setVisibility(tx, talentId, "VISIBLE");
      await this.recordDecision(tx, actor, {
        action: `verification.minor.${approved ? "approve" : "reject"}`,
        entityType: "guardian_consent",
        entityId: talentId,
        from: row.status,
        to: decision,
        reason,
        event: "guardian.decided",
        aggregateType: "talent",
        memberId: talent.memberId,
        type: approved ? "guardian.approved" : "guardian.rejected",
      });
    });
    await this.sessions.refreshMember(talent.memberId);
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "verifications",
    });
    return { talentId, status: decision, reason: reason ?? null };
  }

  /** Turning 18: switch to adult mode once the talent's own KYC is approved. */
  async adultHandover(user: AuthUser) {
    const { talentId, dob } = await this.talent.assertHandoverEligible(user);
    const eighteenth = new Date(
      Date.UTC(dob.getUTCFullYear() + 18, dob.getUTCMonth(), dob.getUTCDate()),
    );
    const ownKyc = await this.db.kycSubmission.findFirst({
      where: {
        memberId: user.id,
        subject: "SELF",
        status: "APPROVED",
        createdAt: { gte: eighteenth },
      },
    });
    if (!ownKyc)
      throw new DomainError("KYC_SUBMISSION_REQUIRED", { required: ["SELF"] });
    await runInTransaction(async (tx) => {
      await this.talent.finishAdultHandover(tx, talentId);
      await tx.guardianConsent.updateMany({
        where: { talentId, archivedAt: null },
        data: { archivedAt: new Date() },
      });
    });
    await this.sessions.refreshMember(user.id);
    return this.talent.ownView(talentId);
  }

  // ------------------------------------------------------------------ admin queues

  /** The generated consent document of a minor; every view is audited. */
  async consentPdf(actor: AuditActor & { user: AuthUser }, talentId: string) {
    const row = await this.db.guardianConsent.findUnique({
      where: { talentId },
      include: { talent: { select: { displayName: true } } },
    });
    if (!row) throw new DomainError("NOT_FOUND");
    const text = await this.db.disclosureText.findUnique({
      where: {
        code_version: {
          code: "GUARDIAN_CONSENT",
          version: row.consentTextVersion,
        },
      },
    });
    const pdf = await renderConsentPdf({
      childName: row.talent.displayName,
      guardianName: row.guardianName,
      relationship: row.relationship,
      // The PDF fonts cover Latin text only, so the English wording is used.
      consentText: text ? label(text.body, "en") : "",
      consentTextVersion: row.consentTextVersion,
      consentedAt: row.consentedAt,
    });
    await runInTransaction((tx) =>
      this.audit.write(tx, actor, {
        action: "documents.view",
        entityType: "guardian_consent",
        entityId: talentId,
        after: { document: "consent.pdf" },
      }),
    );
    return {
      fileName: "guardian-consent.pdf",
      contentBase64: pdf.toString("base64"),
    };
  }

  private async companyRecord(id: string) {
    const row = await this.db.companyVerification.findUnique({
      where: { id },
      include: { company: true },
    });
    if (!row) throw new DomainError("NOT_FOUND");
    return {
      entityType: "company_verification",
      documentIds: row.documentMediaIds,
      record: { ...row, company: await this.company.dto(row.company) },
    };
  }

  private async kycRecord(id: string) {
    const row = await this.db.kycSubmission.findUnique({ where: { id } });
    if (!row) throw new DomainError("NOT_FOUND");
    const talent = await this.db.talentProfile.findUnique({
      where: { memberId: row.memberId },
      select: {
        displayName: true,
        stageName: true,
        dob: true,
        isMinor: true,
        cityId: true,
        categoryCodes: true,
        member: { select: { firstName: true, lastName: true } },
      },
    });
    return {
      entityType: "kyc_submission",
      documentIds: [...row.docMediaIds, row.selfieMediaId].filter(
        (v): v is string => Boolean(v),
      ),
      record: {
        ...kycDto(row),
        memberId: row.memberId,
        provider: row.provider,
        idHashPresent: row.idHash !== null,
        ...(row.idHash
          ? {
              duplicateAccounts: await this.db.kycSubmission.count({
                where: { idHash: row.idHash, NOT: { memberId: row.memberId } },
              }),
            }
          : {}),
        talent: talent
          ? {
              fullName: [talent.member.firstName, talent.member.lastName]
                .filter(Boolean)
                .join(" "),
              displayName: talent.displayName,
              dob: talent.dob,
              isMinor: talent.isMinor,
              cityId: talent.cityId,
              categoryCodes: talent.categoryCodes,
            }
          : null,
      },
    };
  }

  private async minorRecord(id: string) {
    const row = await this.db.guardianConsent.findUnique({
      where: { talentId: id },
      include: {
        talent: {
          select: { member: { select: { phoneE164: true, email: true } } },
        },
      },
    });
    if (!row) throw new DomainError("NOT_FOUND");
    const { talent: contact, ...consent } = row;
    const kycRows = await this.db.kycSubmission.findMany({
      where: { id: { in: [row.guardianKycId, row.childKycId] } },
    });
    return {
      entityType: "guardian_consent",
      documentIds: [
        row.relationshipProofMediaId,
        ...kycRows.flatMap((k) => k.docMediaIds),
      ],
      record: {
        ...consent,
        kyc: kycRows.map(kycDto),
        talent: await this.talent.ownView(row.talentId),
        // The guardian holds the account of a minor.
        guardian: {
          name: row.guardianName,
          relationship: row.relationship,
          phone: contact.member.phoneE164,
          email: contact.member.email,
        },
      },
    };
  }

  private async representativeRecord(id: string) {
    const row = await this.db.companyRepresentativeId.findUnique({
      where: { id },
      include: { company: true },
    });
    if (!row) throw new DomainError("NOT_FOUND");
    return {
      entityType: "company_representative_id",
      documentIds: [row.docMediaId],
      record: { ...row, company: await this.company.dto(row.company) },
    };
  }

  /** Detail with 60-second document URLs; every view is audited. */
  async detail(
    actor: AuditActor & { user: AuthUser },
    type: VerificationType,
    id: string,
  ) {
    const loaders = {
      companies: () => this.companyRecord(id),
      kyc: () => this.kycRecord(id),
      minors: () => this.minorRecord(id),
      representatives: () => this.representativeRecord(id),
    };
    const { entityType, documentIds, record } = await loaders[type]();
    const [views, files] = await Promise.all([
      this.media.viewsByIds(documentIds, 60),
      this.db.mediaAsset.findMany({
        where: { id: { in: documentIds } },
        select: { id: true, fileName: true, sizeBytes: true, status: true },
      }),
    ]);
    const byId = new Map(files.map((file) => [file.id, file]));
    const documents = [...views.values()].map((view) => {
      const file = byId.get(view.id);
      return {
        ...view,
        fileName: file?.fileName ?? null,
        sizeBytes: file ? Number(file.sizeBytes) : null,
        readable: file?.status === "READY",
      };
    });
    await this.db.$transaction(async (tx) => {
      await this.audit.write(tx, actor, {
        action: "documents.view",
        entityType,
        entityId: id,
        after: { documentIds },
      });
    });
    return { record, documents };
  }
}
