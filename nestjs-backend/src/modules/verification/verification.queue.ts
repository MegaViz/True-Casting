/** Staff review queues: companies, talent ID, minors and representative IDs. */
import { Injectable } from "@nestjs/common";
import { Prisma, type ReviewStatus } from "@prisma/client";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { PrismaService } from "../../core/prisma/prisma.service";
import { ageOn } from "../talent/talent.onboarding";
import type { AdminQueueQuery, VerificationType } from "./dto/verification.dto";

const COMPANY_STATUS = {
  PENDING: "UNDER_REVIEW",
  APPROVED: "VERIFIED",
  REJECTED: "REJECTED",
} as const;

/** Guardian ID, child ID, relationship proof and the generated consent. */
const MINOR_DOCUMENTS = 4;

const TABLES: Record<VerificationType, { table: string; id: string }> = {
  companies: { table: "company_verifications", id: "id" },
  kyc: { table: "kyc_submissions", id: "id" },
  minors: { table: "guardian_consents", id: "talent_id" },
  representatives: { table: "company_representative_ids", id: "id" },
};

interface Context {
  query: AdminQueueQuery;
  direction: "asc" | "desc";
  /** Keyset condition on the sort column and the id column. */
  keyset: (time: string, id: string) => object;
  /** Records whose id starts with the searched id, if it looks like one. */
  idMatches: string[];
  contains: { contains: string; mode: "insensitive" } | null;
}

@Injectable()
export class VerificationQueueService {
  constructor(private readonly db: PrismaService) {}

  /** "VRF-019A1B2C" or the start of an id → matching record ids. */
  private async idsStartingWith(type: VerificationType, q: string) {
    const prefix = q.replace(/^VRF-/i, "").toLowerCase();
    if (!/^[0-9a-f][0-9a-f-]{3,35}$/.test(prefix)) return [];
    const { table, id } = TABLES[type];
    const rows = await this.db.$queryRaw<{ id: string }[]>`
      SELECT ${Prisma.raw(id)}::text AS id FROM ${Prisma.raw(table)}
       WHERE ${Prisma.raw(id)}::text LIKE ${`${prefix}%`} LIMIT 100`;
    return rows.map((row) => row.id);
  }

  async queue(type: VerificationType, query: AdminQueueQuery) {
    const after = decodeCursor<{ at: string; id: string }>(query.cursor);
    const direction = query.sort === "newest" ? "desc" : "asc";
    const op = direction === "asc" ? "gt" : "lt";
    const context: Context = {
      query,
      direction,
      keyset: (time, id) =>
        after
          ? {
              OR: [
                { [time]: { [op]: new Date(after.at) } },
                { [time]: new Date(after.at), [id]: { [op]: after.id } },
              ],
            }
          : {},
      idMatches: query.q ? await this.idsStartingWith(type, query.q) : [],
      contains: query.q ? { contains: query.q, mode: "insensitive" } : null,
    };
    switch (type) {
      case "companies":
        return this.companies(context);
      case "kyc":
        return this.kyc(context);
      case "minors":
        return this.minors(context);
      default:
        return this.representatives(context);
    }
  }

  private async companies(c: Context) {
    const rows = await this.db.companyVerification.findMany({
      where: {
        ...(c.query.status ? { status: COMPANY_STATUS[c.query.status] } : {}),
        AND: [
          c.keyset("submittedAt", "id"),
          c.contains
            ? {
                OR: [
                  { company: { companyName: c.contains } },
                  { gstin: c.contains },
                  { id: { in: c.idMatches } },
                ],
              }
            : {},
        ],
      },
      orderBy: [{ submittedAt: c.direction }, { id: c.direction }],
      take: c.query.limit + 1,
      include: {
        company: { select: { companyName: true, categoryCode: true } },
      },
    });
    return toPage(
      rows,
      c.query.limit,
      (row) => ({
        id: row.id,
        companyId: row.companyId,
        companyName: row.company.companyName,
        categoryCode: row.company.categoryCode,
        documentsCount: row.documentMediaIds.length,
        gstin: row.gstin,
        status: row.status,
        submittedAt: row.submittedAt,
        ageHours: Math.floor(
          (Date.now() - row.submittedAt.getTime()) / 3_600_000,
        ),
      }),
      (row) => ({ at: row.submittedAt.toISOString(), id: row.id }),
    );
  }

  private async kyc(c: Context) {
    const rows = await this.db.kycSubmission.findMany({
      where: {
        ...(c.query.status ? { status: c.query.status as ReviewStatus } : {}),
        AND: [
          c.keyset("createdAt", "id"),
          c.contains
            ? {
                OR: [
                  { member: { talentProfile: { displayName: c.contains } } },
                  { id: { in: c.idMatches } },
                ],
              }
            : {},
        ],
      },
      orderBy: [{ createdAt: c.direction }, { id: c.direction }],
      take: c.query.limit + 1,
      include: {
        member: {
          select: {
            talentProfile: {
              select: { displayName: true, categoryCodes: true },
            },
          },
        },
      },
    });
    return toPage(
      rows,
      c.query.limit,
      (row) => ({
        id: row.id,
        subject: row.subject,
        docType: row.docType,
        idLast4: row.idLast4,
        status: row.status,
        reason: row.reason,
        submittedAt: row.createdAt,
        reviewedAt: row.reviewedAt,
        memberId: row.memberId,
        name: row.member.talentProfile?.displayName ?? "",
        categoryCodes: row.member.talentProfile?.categoryCodes ?? [],
        documentsCount: row.docMediaIds.length,
        hasSelfie: row.selfieMediaId !== null,
      }),
      (row) => ({ at: row.createdAt.toISOString(), id: row.id }),
    );
  }

  private async minors(c: Context) {
    const rows = await this.db.guardianConsent.findMany({
      where: {
        ...(c.query.status ? { status: c.query.status as ReviewStatus } : {}),
        archivedAt: null,
        AND: [
          c.keyset("consentedAt", "talentId"),
          c.contains
            ? {
                OR: [
                  { talent: { displayName: c.contains } },
                  { guardianName: c.contains },
                  { talentId: { in: c.idMatches } },
                ],
              }
            : {},
        ],
      },
      orderBy: [{ consentedAt: c.direction }, { talentId: c.direction }],
      take: c.query.limit + 1,
      include: { talent: { select: { displayName: true, dob: true } } },
    });
    const submitted = new Set(
      (
        await this.db.kycSubmission.findMany({
          where: {
            id: { in: rows.flatMap((r) => [r.guardianKycId, r.childKycId]) },
          },
          select: { id: true },
        })
      ).map((row) => row.id),
    );
    return toPage(
      rows,
      c.query.limit,
      (row) => ({
        talentId: row.talentId,
        childName: row.talent.displayName,
        age: row.talent.dob ? ageOn(row.talent.dob) : null,
        guardianName: row.guardianName,
        relationship: row.relationship,
        status: row.status,
        consentedAt: row.consentedAt,
        // Relationship proof and consent always exist with the record itself.
        documentsCount:
          2 +
          [row.guardianKycId, row.childKycId].filter((id) => submitted.has(id))
            .length,
        documentsRequired: MINOR_DOCUMENTS,
      }),
      (row) => ({ at: row.consentedAt.toISOString(), id: row.talentId }),
    );
  }

  private async representatives(c: Context) {
    const rows = await this.db.companyRepresentativeId.findMany({
      where: {
        ...(c.query.status ? { status: c.query.status as ReviewStatus } : {}),
        AND: [
          c.keyset("submittedAt", "id"),
          c.contains
            ? {
                OR: [
                  { company: { companyName: c.contains } },
                  { company: { representativeName: c.contains } },
                  { id: { in: c.idMatches } },
                ],
              }
            : {},
        ],
      },
      orderBy: [{ submittedAt: c.direction }, { id: c.direction }],
      take: c.query.limit + 1,
      include: {
        company: { select: { companyName: true, representativeName: true } },
      },
    });
    return toPage(
      rows,
      c.query.limit,
      (row) => ({
        id: row.id,
        companyId: row.companyId,
        companyName: row.company.companyName,
        representativeName: row.company.representativeName,
        docType: row.docType,
        idLast4: row.idLast4,
        status: row.status,
        submittedAt: row.submittedAt,
        documentsCount: 1,
      }),
      (row) => ({ at: row.submittedAt.toISOString(), id: row.id }),
    );
  }
}
