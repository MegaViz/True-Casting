import { z } from "zod";

const kinds = [
  "PROFILE_PHOTO",
  "CASTING_PHOTO",
  "SAMPLE_REEL",
  "SHOWREEL",
  "AUDITION",
  "KYC_DOC",
  "SELFIE",
  "VERIFICATION_DOC",
  "LOGO",
  "BANNER",
  "LISTING_REF",
] as const;

export const createUploadSchema = z
  .object({
    kind: z.enum(kinds),
    mime: z.string().trim().toLowerCase().max(100),
    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(1024 * 1024 * 1024),
    fileName: z.string().trim().max(200).optional(),
    sha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();
export type CreateUploadDto = z.infer<typeof createUploadSchema>;

export const partsSchema = z
  .object({
    partNumbers: z.array(z.number().int().min(1).max(10_000)).min(1).max(100),
  })
  .strict();

export const completeSchema = z
  .object({
    parts: z
      .array(
        z
          .object({
            partNumber: z.number().int().min(1).max(10_000),
            etag: z.string().min(1).max(200),
          })
          .strict(),
      )
      .max(10_000)
      .optional(),
  })
  .strict();
export type CompleteUploadDto = z.infer<typeof completeSchema>;
