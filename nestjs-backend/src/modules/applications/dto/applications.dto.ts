import { z } from "zod";
import { csv, cursorQuery, isoDate } from "../../../common/dto/common.dto";

const paise = z.number().int().min(0).max(1e13);
const int = (min: number, max: number) =>
  z.coerce.number().int().min(min).max(max);
const statuses = z.enum([
  "APPLIED",
  "SHORTLISTED",
  "SELECTED",
  "DECLINED",
  "WITHDRAWN",
]);

export const applySchema = z
  .object({
    listingId: z.uuid(),
    roleId: z.uuid().optional(),
    quotePaise: paise.optional(),
    pitch: z.string().trim().max(1000).optional(),
    availableFrom: isoDate.optional(),
    availableTo: isoDate.optional(),
    auditionMediaId: z.uuid().optional(),
    negotiation: z
      .object({
        requestedPaise: paise,
        reason: z.string().trim().max(500).optional(),
      })
      .strict()
      .optional(),
    disclosures: z
      .object({
        /** Accepted ASCI #ad disclosure version (collabs). */
        ad: z.number().int().positive().optional(),
        /** Accepted scene disclosure version (casting calls). */
        scene: z.number().int().positive().optional(),
        /** On-set guardian notice acknowledged (child roles). */
        guardianNotice: z.boolean().optional(),
      })
      .strict()
      .default({}),
  })
  .strict()
  .refine(
    (v) =>
      !v.availableFrom || !v.availableTo || v.availableFrom <= v.availableTo,
    {
      message: "availableFrom must not be after availableTo",
      path: ["availableTo"],
    },
  );
export type ApplyDto = z.infer<typeof applySchema>;

export const mineQuery = z
  .object({ status: statuses.optional(), ...cursorQuery })
  .strict();
export type MineApplicationsQuery = z.infer<typeof mineQuery>;

export const applicantsQuery = z
  .object({
    status: statuses.optional(),
    roleId: z.uuid().optional(),
    q: z.string().trim().min(2).max(80).optional(),
    verified: z.enum(["true", "false"]).optional(),
    city: int(1, 1e9).optional(),
    languages: csv().optional(),
    followersMin: int(0, 1e10).optional(),
    followersMax: int(0, 1e10).optional(),
    ageMin: int(1, 100).optional(),
    ageMax: int(1, 100).optional(),
    gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
    /** Paise, on the minimum rate or else the day rate. */
    rateMin: int(0, 1e13).optional(),
    rateMax: int(0, 1e13).optional(),
    ...cursorQuery,
  })
  .strict();
export type ApplicantsQuery = z.infer<typeof applicantsQuery>;

export const declineSchema = z
  .object({ reason: z.string().trim().max(500).optional() })
  .strict();
export const negotiationSchema = z
  .object({
    requestedPaise: paise,
    reason: z.string().trim().max(500).optional(),
  })
  .strict();
