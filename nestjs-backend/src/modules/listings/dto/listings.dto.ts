import { z } from "zod";
import {
  adminCursorQuery,
  csv,
  cursorQuery,
  isoDate,
} from "../../../common/dto/common.dto";

const code = z.string().trim().min(1).max(48);
const paise = z.number().int().min(0).max(1e13);
const gender = z.enum(["MALE", "FEMALE", "OTHER"]);
const platform = z.enum(["INSTAGRAM", "YOUTUBE", "FACEBOOK"]);

export const createListingSchema = z
  .object({ type: z.enum(["COLLAB", "CASTING"]) })
  .strict();

export const deliverableSchema = z
  .object({
    kind: z.enum([
      "IG_REEL",
      "IG_STORY",
      "IG_POST",
      "YT_VIDEO",
      "YT_SHORT",
      "FB_POST",
      "FB_REEL",
      "LIVE",
      "EVENT",
      "USAGE_ADDON",
      "OTHER",
    ]),
    count: z.number().int().min(1).max(100),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

export const patchListingSchema = z
  .object({
    version: z.number().int().positive(),
    title: z.string().trim().max(140).optional(),
    description: z.string().trim().max(5000).optional(),
    categoryCodes: z.array(code).max(10).optional(),
    languageCodes: z.array(code).max(10).optional(),
    cityIds: z.array(z.number().int().positive()).max(20).optional(),
    isRemote: z.boolean().optional(),
    platforms: z.array(platform).max(3).optional(),
    compensationType: z
      .enum(["PAID", "BARTER", "AFFILIATE", "REIMBURSEMENT", "UNPAID"])
      .nullish(),
    budgetMinPaise: paise.nullish(),
    budgetMaxPaise: paise.nullish(),
    barterDetails: z.string().trim().max(1000).nullish(),
    barterValuePaise: paise.nullish(),
    affiliateTerms: z.string().trim().max(1000).nullish(),
    reimbursementCapPaise: paise.nullish(),
    deliverables: z.array(deliverableSchema).max(20).optional(),
    genderPref: z.array(gender).max(3).optional(),
    ageMin: z.number().int().min(1).max(100).nullish(),
    ageMax: z.number().int().min(1).max(100).nullish(),
    followerMin: z.number().int().min(0).max(1e10).nullish(),
    followerMax: z.number().int().min(0).max(1e10).nullish(),
    /** Casting calls only. */
    projectType: z
      .enum(["FEATURE_FILM", "WEB_SERIES", "AD_TVC", "MUSIC_VIDEO"])
      .nullish(),
    /** Collabs only. */
    adDisclosureText: z.string().trim().max(500).nullish(),
    nicheCodes: z.array(code).max(10).optional(),
    applyBy: isoDate.nullish(),
    shootStart: isoDate.nullish(),
    shootEnd: isoDate.nullish(),
    locationText: z.string().trim().max(200).nullish(),
    sceneDisclosureCodes: z.array(code).max(20).optional(),
    sceneDisclosureConfirmed: z.boolean().optional(),
    contentDisclosure: z.string().trim().max(1000).nullish(),
    referenceMediaIds: z.array(z.uuid()).max(10).optional(),
    /** Promotion to apply once the post is live; null for a free listing. */
    promotionCode: z.string().trim().min(1).max(32).nullish(),
  })
  .strict();
export type PatchListingDto = z.infer<typeof patchListingSchema>;

export const roleSchema = z
  .object({
    /** Existing role; without it the role is new. */
    id: z.uuid().optional(),
    title: z.string().trim().min(2).max(120),
    gender: gender.nullish(),
    ageMin: z.number().int().min(1).max(100).nullish(),
    ageMax: z.number().int().min(1).max(100).nullish(),
    isChildRole: z.boolean().default(false),
    description: z.string().trim().max(2000).nullish(),
    payPaise: paise.nullish(),
    payUnit: z.enum(["DAY", "PROJECT"]).nullish(),
    openings: z.number().int().min(1).max(500).default(1),
    auditionRequired: z.boolean().default(false),
    auditionInstructions: z.string().trim().max(2000).nullish(),
  })
  .strict()
  .refine((r) => r.ageMin == null || r.ageMax == null || r.ageMin <= r.ageMax, {
    message: "ageMin must not exceed ageMax",
    path: ["ageMin"],
  });
export const putRolesSchema = z
  .object({
    version: z.number().int().positive(),
    roles: z.array(roleSchema).min(1).max(30),
  })
  .strict();
export type PutRolesDto = z.infer<typeof putRolesSchema>;

const statuses = z.enum([
  "DRAFT",
  "UNDER_REVIEW",
  "LIVE",
  "CLOSED",
  "COMPLETED",
  "REJECTED",
  "REMOVED",
]);

export const mineQuery = z
  .object({
    status: statuses.optional(),
    type: z.enum(["COLLAB", "CASTING"]).optional(),
    ...cursorQuery,
  })
  .strict();
export type MineQuery = z.infer<typeof mineQuery>;

export const adminListingsQuery = z
  .object({
    status: statuses.default("UNDER_REVIEW"),
    type: z.enum(["COLLAB", "CASTING"]).optional(),
    ...adminCursorQuery,
  })
  .strict();
export type AdminListingsQuery = z.infer<typeof adminListingsQuery>;

export const featureSchema = z
  .object({
    days: z.number().int().min(1).max(90),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const feedQuery = z
  .object({
    payType: z
      .enum(["PAID", "BARTER", "AFFILIATE", "REIMBURSEMENT", "UNPAID"])
      .optional(),
    city: z.coerce.number().int().positive().optional(),
    lang: csv(code, 10).optional(),
    category: csv(code, 10).optional(),
    role: csv(code, 10).optional(),
    age: z.coerce.number().int().min(1).max(100).optional(),
    gender: gender.optional(),
    platform: platform.optional(),
    q: z.string().trim().min(2).max(80).optional(),
    sort: z.enum(["match", "recent"]).optional(),
    ...cursorQuery,
  })
  .strict();
export type FeedQuery = z.infer<typeof feedQuery>;
