import { z } from "zod";

const base64 = (max: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, "Expected base64")
    .min(4)
    .max(max);

export const deviceIdParam = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{8,64}$/, "Invalid device id");

export const registerDeviceSchema = z
  .object({
    platform: z.enum(["WEB", "IOS", "ANDROID"]),
    /** Public signature key (MLS credential), base64. */
    credential: base64(1_024),
  })
  .strict();
export type RegisterDeviceDto = z.infer<typeof registerDeviceSchema>;

export const keyPackagesSchema = z
  .object({ keyPackages: z.array(base64(4_096)).min(1).max(50) })
  .strict();

export const claimSchema = z
  .object({
    threadId: z.uuid(),
    /** E2EE device row ids (from GET /e2ee/threads/:id/devices). */
    deviceIds: z.array(z.uuid()).min(1).max(50),
  })
  .strict();
export type ClaimDto = z.infer<typeof claimSchema>;

export const commitSchema = z
  .object({
    /** Sending device (client id). */
    deviceId: deviceIdParam,
    /** The epoch this commit was built on; must equal the thread's current epoch. */
    epoch: z.coerce.number().int().min(0),
    /** Required for the first commit (epoch 0), which creates the group. */
    groupId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{8,128}$/)
      .optional(),
    /** MLS commit for existing members; absent for the group-creating commit. */
    commit: base64(64_000).optional(),
    /** MLS Welcome for the added devices. */
    welcome: base64(256_000).optional(),
    welcomeDeviceIds: z.array(z.uuid()).max(100).default([]),
  })
  .strict()
  .refine((v) => v.welcomeDeviceIds.length === 0 || v.welcome, {
    message: "welcome is required when devices are added",
    path: ["welcome"],
  })
  .refine((v) => v.epoch > 0 || v.groupId, {
    message: "groupId is required to create the group",
    path: ["groupId"],
  });
export type CommitDto = z.infer<typeof commitSchema>;

export const inboxQuery = z
  .object({
    deviceId: deviceIdParam,
    after: z.coerce.number().int().min(0).default(0),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  })
  .strict();
export type InboxQuery = z.infer<typeof inboxQuery>;

export const ackSchema = z
  .object({ deviceId: deviceIdParam, upToId: z.coerce.number().int().min(1) })
  .strict();

export const backupSchema = z
  .object({ version: z.number().int().min(1), blob: base64(2_000_000) })
  .strict();

export const DECRYPT_FAILURE_CODES = [
  "NO_GROUP",
  "EPOCH_MISSING",
  "BAD_MESSAGE",
  "WELCOME_FAILED",
  "COMMIT_FAILED",
  "STATE_LOST",
] as const;

export const telemetrySchema = z
  .object({
    reasonCode: z.enum(DECRYPT_FAILURE_CODES),
    count: z.number().int().min(1).max(100).default(1),
  })
  .strict();
