/**
 * Runtime shapes of the API's public responses that ISR pages cache (profiles, listing shares,
 * sitemap indexes). A response that does not match is treated as "API unavailable", so ISR keeps
 * serving the last good page instead of caching a broken one. Each schema `satisfies` its
 * TypeScript type, so the two cannot drift apart silently.
 */
import { z } from "zod";
import type {
  CompensationType,
  Gender,
  ListingType,
  MediaKind,
  MediaStatus,
  MediaView,
  PublicCompany,
  PublicListing,
  PublicProfile,
  PublicTalent,
  SocialPlatform,
} from "@/lib/api/types";

/** Enum fields accept any string: a new backend value must not take a public page down. */
const code = <T extends string>() =>
  z.custom<T>((value) => typeof value === "string");

const mediaView = z.object({
  id: z.string(),
  kind: code<MediaKind>(),
  status: code<MediaStatus>(),
  mime: z.string(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  durationMs: z.number().nullable(),
  url: z.string().nullable(),
  expiresAt: z.string().nullable(),
  variants: z.record(z.string(), z.string()),
  posterUrl: z.string().nullable(),
}) satisfies z.ZodType<MediaView>;

const mediaSlot = z.object({
  position: z.number(),
  media: mediaView.nullable(),
});

const publicTalent = z.object({
  id: z.string(),
  handle: z.string(),
  displayName: z.string(),
  stageName: z.string().nullable(),
  profilePhoto: mediaView.nullable(),
  cityId: z.number().nullable(),
  bio: z.string().nullable(),
  languageCodes: z.array(z.string()),
  categoryCodes: z.array(z.string()),
  nicheCodes: z.array(z.string()),
  followerTier: z.string().nullable(),
  primaryPlatform: code<SocialPlatform>().nullable(),
  media: z.object({
    castingPhotos: z.array(mediaSlot),
    showreel: z.array(mediaSlot),
    portfolio: z.array(mediaSlot),
  }),
  kycVerified: z.boolean(),
}) satisfies z.ZodType<PublicTalent>;

const publicCompany = z.object({
  handle: z.string(),
  name: z.string(),
  logoUrl: z.string().nullable(),
  verified: z.boolean(),
  clientBadge: z.boolean(),
  categoryCode: z.string().nullable(),
  cityId: z.number().nullable(),
  website: z.string().nullable(),
  about: z.string().nullable(),
  listings: z.array(
    z.object({
      slug: z.string(),
      title: z.string(),
      type: code<ListingType>(),
      publishedAt: z.string().nullable(),
    }),
  ),
}) satisfies z.ZodType<PublicCompany>;

const profileType = z.enum(["talent", "company"]);

export const publicProfileSchema = z.union([
  z.object({
    status: z.literal("moved"),
    type: profileType,
    handle: z.string(),
  }),
  z.object({
    status: z.literal("live"),
    type: z.literal("talent"),
    handle: z.string(),
    talent: publicTalent,
  }),
  z.object({
    status: z.literal("live"),
    type: z.literal("company"),
    handle: z.string(),
    company: publicCompany,
  }),
]) satisfies z.ZodType<PublicProfile>;

export const publicListingSchema = z.object({
  id: z.string(),
  slug: z.string(),
  type: code<ListingType>(),
  title: z.string(),
  description: z.string(),
  categoryCodes: z.array(z.string()),
  languageCodes: z.array(z.string()),
  cityIds: z.array(z.number()),
  isRemote: z.boolean(),
  compensationType: code<CompensationType>().nullable(),
  applyBy: z.string().nullable(),
  roles: z.array(
    z.object({
      title: z.string(),
      gender: code<Gender>().nullable(),
      ageMin: z.number().nullable(),
      ageMax: z.number().nullable(),
    }),
  ),
  company: z.object({
    handle: z.string(),
    name: z.string(),
    verified: z.boolean(),
    logoUrl: z.string().nullable(),
  }),
  publishedAt: z.string().nullable(),
}) satisfies z.ZodType<PublicListing>;

const page = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

export const listingIndexSchema = page(
  z.object({ slug: z.string(), title: z.string(), updatedAt: z.string() }),
);

export const profileIndexSchema = page(
  z.object({ handle: z.string(), updatedAt: z.string() }),
);

/** The data if it matches the schema (or there is none); null and a server log line otherwise. */
export function checkShape<T>(
  path: string,
  data: unknown,
  schema?: z.ZodType<T>,
): T | null {
  if (!schema) return data as T;
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  console.error(
    `Public API response for ${path} does not match its schema:`,
    parsed.error.issues.slice(0, 5),
  );
  return null;
}
