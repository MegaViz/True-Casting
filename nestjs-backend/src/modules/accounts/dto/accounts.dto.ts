import { z } from "zod";

export const patchMeSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().max(100).optional(),
    locale: z.enum(["en", "te", "hi"]).optional(),
    /** Share chat read receipts and "online" with the other side (default off for minors). */
    chatActivityVisible: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "Nothing to update",
    path: ["firstName"],
  });
export type PatchMeDto = z.infer<typeof patchMeSchema>;

export const deviceIdParam = z
  .string()
  .trim()
  .min(8)
  .max(64)
  .regex(/^[A-Za-z0-9._:-]+$/);

export const deviceSchema = z
  .object({
    platform: z.enum(["ANDROID", "IOS", "WEB"]),
    appVersion: z.string().trim().max(32).optional(),
    locale: z.enum(["en", "te", "hi"]).optional(),
    pushToken: z.string().trim().min(10).max(4096).nullish(),
  })
  .strict();
export type DeviceDto = z.infer<typeof deviceSchema>;

export const consentSchema = z
  .object({
    kind: z.enum(["TERMS", "PRIVACY", "WHATSAPP_OPT_IN", "MARKETING"]),
    version: z.string().trim().min(1).max(32),
    granted: z.boolean().default(true),
  })
  .strict();
export type ConsentDto = z.infer<typeof consentSchema>;

/** Re-confirmation: SMS code (phone accounts), password (email accounts) or TOTP (staff). */
export const deletionSchema = z
  .object({
    otpCode: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
    password: z.string().min(1).max(128).optional(),
    googleIdToken: z.string().min(20).max(4096).optional(),
    totpCode: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
  })
  .strict();
export type DeletionDto = z.infer<typeof deletionSchema>;
