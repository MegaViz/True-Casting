import { z } from "zod";
import { httpUrl, isoDate } from "../../../common/dto/common.dto";
import { isProfileLink } from "../../../core/text/profile-links";
import { isSocialPostUrl } from "../../../core/text/social-links";

const code = z.string().trim().min(1).max(48);
const paise = z.number().int().min(0).max(1e13);
const uuid = z.uuid();

export const basicSchema = z
  .object({
    displayName: z.string().trim().min(2).max(80),
    stageName: z.string().trim().max(80).nullish(),
    gender: z.enum(["MALE", "FEMALE", "OTHER"]),
    dob: isoDate,
    cityId: z.number().int().positive(),
    languageCodes: z.array(code).min(1).max(10),
    bio: z.string().trim().max(1000).nullish(),
    profilePhotoMediaId: uuid.nullish(),
    guardian: z
      .object({
        name: z.string().trim().min(2).max(120),
        relationship: z.enum(["PARENT", "LEGAL_GUARDIAN"]),
      })
      .strict()
      .optional(),
  })
  .strict();
export type BasicDto = z.infer<typeof basicSchema>;

export const categoriesSchema = z
  .object({ categoryCodes: z.array(code).min(1).max(6) })
  .strict();
export const interestsSchema = z
  .object({ interestCodes: z.array(code).min(1).max(15) })
  .strict();

export const DELIVERABLES = [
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
] as const;

export const creatorSchema = z
  .object({
    nicheCodes: z.array(code).min(1).max(10),
    rateCard: z
      .array(
        z
          .object({
            deliverable: z.enum(DELIVERABLES),
            pricePaise: paise,
            note: z.string().trim().max(60).optional(),
          })
          .strict(),
      )
      .max(20)
      .default([]),
    audienceNotes: z.string().trim().max(500).nullish(),
    /** Instagram / YouTube / Facebook links; each counts as one sample reel. */
    sampleReelUrls: z
      .array(
        z
          .string()
          .trim()
          .max(500)
          .refine(
            isSocialPostUrl,
            "Use an Instagram, YouTube or Facebook link",
          ),
      )
      .max(2)
      .default([]),
    /** Optional title per sample reel URL, in the same order. */
    sampleReelTitles: z.array(z.string().trim().max(40)).max(2).default([]),
  })
  .strict();
export type CreatorDto = z.infer<typeof creatorSchema>;

export const socialSchema = z
  .object({
    handle: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .transform((value) => value.replace(/^@/, "")),
    profileUrl: httpUrl.nullish(),
    followers: z.number().int().min(0).max(1e10),
    avgViews: z.number().int().min(0).max(1e11).nullish(),
    engagementRate: z.number().min(0).max(100).nullish(),
  })
  .strict();
export type SocialDto = z.infer<typeof socialSchema>;
export const platformParam = z.enum(["INSTAGRAM", "YOUTUBE", "FACEBOOK"]);

export const castingSchema = z
  .object({
    heightCm: z.number().int().min(50).max(250),
    bodyType: code,
    screenAgeMin: z.number().int().min(1).max(100),
    screenAgeMax: z.number().int().min(1).max(100),
    sceneComfortCodes: z.array(code).max(20),
    /** An empty list must be explicitly confirmed. */
    sceneComfortConfirmed: z.literal(true),
    skills: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
    dayRatePaise: paise.nullish(),
    /** Link instead of an uploaded showreel. */
    showreelUrl: z
      .string()
      .trim()
      .max(500)
      .refine(isSocialPostUrl, "Use an Instagram, YouTube or Facebook link")
      .nullish(),
    baseCityId: z.number().int().positive().nullish(),
  })
  .strict()
  .refine((v) => v.screenAgeMin <= v.screenAgeMax, {
    message: "screenAgeMin must not exceed screenAgeMax",
    path: ["screenAgeMin"],
  });
export type CastingDto = z.infer<typeof castingSchema>;

export const slotParam = z.enum([
  "CASTING_PHOTO",
  "SAMPLE_REEL",
  "SHOWREEL",
  "PORTFOLIO",
]);
export const positionParam = z.coerce.number().int().min(0).max(9);
export const attachMediaSchema = z.object({ mediaId: uuid }).strict();

export const ratesSchema = z
  .object({
    minRatePaise: paise.nullish(),
    dayRatePaise: paise.nullish(),
    ratesNote: z.string().trim().max(500).nullish(),
  })
  .strict();
export type RatesDto = z.infer<typeof ratesSchema>;

export const availabilitySchema = z
  .object({ openToOpportunities: z.boolean() })
  .strict();

export const linkSchema = z
  .object({
    kind: z.enum(["PORTFOLIO", "PAST_BRAND"]),
    url: z
      .string()
      .trim()
      .max(500)
      .refine(isProfileLink, "Enter an https link"),
    label: z.string().trim().min(1).max(80).optional(),
  })
  .strict()
  .refine((v) => v.kind !== "PAST_BRAND" || v.label, {
    message: "Add the brand name",
    path: ["label"],
  });
export type LinkDto = z.infer<typeof linkSchema>;

/** `listingId`: the company's post to compute the match for. */
export const viewQuery = z.object({ listingId: uuid.optional() }).strict();
