import { z } from "zod";
import { adminCursorQuery } from "../../../common/dto/common.dto";

const uuid = z.uuid();

export const companyVerificationSchema = z
  .object({
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .transform((v) => v.replace(/[\s-]/g, ""))
      .pipe(z.string().length(15))
      .optional(),
    documentMediaIds: z.array(uuid).min(1).max(5),
  })
  .strict();
export type CompanyVerificationDto = z.infer<typeof companyVerificationSchema>;

export const kycSubmissionSchema = z
  .object({
    subject: z.enum(["SELF", "GUARDIAN", "CHILD"]),
    docType: z.enum([
      "AADHAAR",
      "PAN",
      "PASSPORT",
      "BIRTH_CERTIFICATE",
      "SCHOOL_ID",
    ]),
    /** Aadhaar, PAN and passport; certificates and school ids have no number. */
    idLast4: z
      .string()
      .regex(/^[0-9A-Za-z]{4}$/)
      .optional(),
    /** Optional full number: validated and HMAC'd for duplicate detection, never stored. */
    idNumber: z.string().trim().max(20).optional(),
    docMediaIds: z.array(uuid).min(1).max(4),
    selfieMediaId: uuid.optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const issue = (field: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [field], message });
    if (
      v.docType === "AADHAAR" ||
      v.docType === "PAN" ||
      v.docType === "PASSPORT"
    ) {
      if (!v.idLast4) issue("idLast4", "Enter the last 4 characters");
      return;
    }
    if (v.subject !== "CHILD")
      issue("docType", "This document is accepted for a child only");
    if (v.idLast4) issue("idLast4", "Not used for this document");
    if (v.idNumber) issue("idNumber", "Not used for this document");
  });
export type KycSubmissionDto = z.infer<typeof kycSubmissionSchema>;

export const representativeIdSchema = z
  .object({
    docType: z.enum(["AADHAAR", "PAN"]),
    idLast4: z.string().regex(/^[0-9A-Za-z]{4}$/),
    docMediaId: uuid,
  })
  .strict();
export type RepresentativeIdDto = z.infer<typeof representativeIdSchema>;

export const guardianConsentSchema = z
  .object({
    guardianName: z.string().trim().min(2).max(120),
    relationship: z.enum(["PARENT", "LEGAL_GUARDIAN"]),
    relationshipProofMediaId: uuid,
    consentTextVersion: z.number().int().positive(),
  })
  .strict();
export type GuardianConsentDto = z.infer<typeof guardianConsentSchema>;

export const verificationTypeParam = z.enum([
  "companies",
  "kyc",
  "minors",
  "representatives",
]);
export type VerificationType = z.infer<typeof verificationTypeParam>;

export const adminQueueQuery = z
  .object({
    /** Absent: every status. */
    status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
    /** Name, GSTIN, or a record id with or without "VRF-". */
    q: z.string().trim().min(2).max(80).optional(),
    sort: z.enum(["oldest", "newest"]).default("oldest"),
    ...adminCursorQuery,
  })
  .strict();
export type AdminQueueQuery = z.infer<typeof adminQueueQuery>;
