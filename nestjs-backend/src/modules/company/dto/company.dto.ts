import { z } from "zod";
import { httpUrl } from "../../../common/dto/common.dto";
import { BUDGET_RANGES, HIRING_TYPES } from "../company-work";

export const updateCompanySchema = z
  .object({
    companyName: z.string().trim().min(2).max(120),
    representativeName: z.string().trim().min(2).max(120),
    designation: z.string().trim().min(2).max(80).nullish(),
    workEmail: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    categoryCode: z.string().trim().min(1).max(48),
    cityId: z.number().int().positive(),
    /** A link, or a social handle (shown as plain text: it names no network). */
    website: z
      .union([httpUrl, z.string().regex(/^@[A-Za-z0-9._]{2,50}$/)])
      .nullish(),
    logoMediaId: z.uuid().nullish(),
    about: z.string().trim().max(2000).nullish(),
    billingStateCode: z
      .string()
      .regex(/^\d{2}$/)
      .nullish(),
    /** Onboarding steps 2 and 3; left untouched when omitted. */
    hiringTypes: z
      .array(z.enum(HIRING_TYPES))
      .max(HIRING_TYPES.length)
      .optional(),
    hiringCityIds: z.array(z.number().int().positive()).max(20).optional(),
    budgetRange: z.enum(BUDGET_RANGES).nullish(),
    languageCodes: z.array(z.string().min(1).max(8)).max(30).optional(),
    verifiedFirst: z.boolean().optional(),
    billingAddress: z
      .object({
        line1: z.string().trim().min(1).max(200),
        line2: z.string().trim().max(200).optional(),
        city: z.string().trim().min(1).max(100),
        pincode: z.string().regex(/^\d{6}$/),
      })
      .strict()
      .nullish(),
  })
  .strict();
export type UpdateCompanyDto = z.infer<typeof updateCompanySchema>;

export const workEmailCodeSchema = z
  .object({ code: z.string().regex(/^\d{6}$/) })
  .strict();
