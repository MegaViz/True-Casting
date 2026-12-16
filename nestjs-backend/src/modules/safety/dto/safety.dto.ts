import { z } from "zod";
import { adminCursorQuery, csv } from "../../../common/dto/common.dto";

const sources = z.enum(["CHAT", "PROFILE", "LISTING", "AUTO_FLAG"]);
const reasons = z.enum([
  "SPAM",
  "HARASSMENT",
  "ABUSIVE_LANGUAGE",
  "FAKE_PROFILE",
  "SCAM",
  "NUDITY_SEXUAL",
  "MINOR_SAFETY",
  "CONTACT_SHARING",
  "PAYMENT_DISPUTE",
  "OTHER",
]);

export const createReportSchema = z
  .object({
    targetType: z.enum([
      "MEMBER",
      "LISTING",
      "MESSAGE",
      "THREAD",
      "TALENT",
      "COMPANY",
    ]),
    targetId: z.string().trim().min(1).max(64),
    reason: reasons,
    details: z.string().trim().max(2000).optional(),
    /**
     * End-to-end encrypted chat only: the messages the reporter decrypted on
     * their device, so staff can review them (Q-X4). Ignored for other targets.
     */
    evidence: z
      .array(
        z
          .object({
            messageId: z.string().regex(/^\d{1,19}$/),
            text: z.string().max(2000),
          })
          .strict(),
      )
      .max(20)
      .optional(),
  })
  .strict();
export type CreateReportDto = z.infer<typeof createReportSchema>;

export const blockSchema = z.object({ memberId: z.uuid() }).strict();

export const adminReportsQuery = z
  .object({
    /** Absent: open and in review. */
    status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED", "ALL"]).optional(),
    source: csv().pipe(z.array(sources).max(4)).optional(),
    /** Id, reason or the name of either side. */
    q: z.string().trim().min(2).max(80).optional(),
    sort: z.enum(["priority", "newest", "oldest"]).default("priority"),
    priority: z.coerce.number().int().min(0).max(2).optional(),
    ...adminCursorQuery,
  })
  .strict();
export type AdminReportsQuery = z.infer<typeof adminReportsQuery>;

export const resolveSchema = z
  .object({
    action: z.enum([
      "DISMISS",
      "WARN",
      "SUSPEND",
      "BLOCK",
      "REMOVE_LISTING",
      "REMOVE_MESSAGE",
    ]),
    note: z.string().trim().min(3).max(2000),
    suspendDays: z.number().int().min(1).max(365).optional(),
  })
  .strict();
export type ResolveDto = z.infer<typeof resolveSchema>;

export const assignSchema = z
  .object({ assigneeId: z.uuid().optional() })
  .strict();
