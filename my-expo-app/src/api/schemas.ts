import { z } from 'zod';

import { ApiError } from '@/api/errors';
import type { AppConfig, MeResponse, SessionPayload, SignInResult } from '@/api/types';

const text = z.string();
const bool = z.boolean();
const onboardingStep = z.enum([
  'ROLE',
  'BASIC_DETAILS',
  'CATEGORIES',
  'INTERESTS',
  'CREATOR',
  'CASTING',
  'RATES',
  'KYC',
  'COMPANY_PROFILE',
  'WORK_EMAIL',
  'VERIFICATION',
  'DONE',
]);
const mfaMethod = z.enum(['EMAIL', 'TOTP']);
const user = z.looseObject({
  id: text.min(1),
  username: text,
  email: text.nullable(),
  phone: text.nullable(),
  firstName: text,
  lastName: text,
  name: text,
  role: z.enum(['Admin', 'Support', 'Manager', 'member']),
  accountType: z.enum(['TALENT', 'COMPANY', 'STAFF']).nullable(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'BLOCKED', 'PENDING_DELETION', 'DELETED']),
  statusReason: text.nullable(),
  onboardingStep,
  locale: z.enum(['en', 'te', 'hi']),
  isActive: bool,
  emailVerified: bool,
  phoneVerified: bool,
  mfaEnabled: bool,
  mfaMethod: mfaMethod.nullish(),
  createdAt: text,
  updatedAt: text,
});

export const sessionSchema = z.looseObject({
  accessToken: text.min(1),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().positive(),
  refreshToken: text.min(1).optional(),
  user,
  isNewMember: bool.optional(),
  onboardingStep: onboardingStep.optional(),
  mfaEnrolmentRequired: bool.optional(),
}) satisfies z.ZodType<SessionPayload>;

const mfaChallenge = z.looseObject({
  mfaRequired: z.literal(true),
  mfaToken: text.min(1),
  expiresIn: z.number().positive(),
  method: mfaMethod,
  emailHint: text.optional(),
  resendAfter: z.number().optional(),
});

// An incomplete MFA challenge must never fall back to the session branch.
export const signInSchema = z.union([
  mfaChallenge,
  sessionSchema.extend({ mfaRequired: z.literal(false).optional() }),
]) satisfies z.ZodType<SignInResult>;

const featureFlags = z.looseObject({
  phoneLogin: bool,
  purchases: bool,
  featuredListings: bool,
  emailNotifications: bool,
  maintenance: bool,
  memberMfa: bool.optional(),
  chatReceipts: bool.optional(),
  chatPresence: bool.optional(),
  e2eeChat: bool.optional(),
});

export const meSchema = z.looseObject({
  user,
  profile: z
    .discriminatedUnion('type', [
      z.looseObject({ type: z.literal('TALENT'), id: text, isMinor: bool }),
      z.looseObject({ type: z.literal('COMPANY'), id: text, verified: bool }),
    ])
    .nullable(),
  onboarding: z.looseObject({
    step: onboardingStep,
    completedSteps: z.array(onboardingStep),
    missing: z.array(
      z.looseObject({ step: onboardingStep, fields: z.array(text), optional: bool.optional() })
    ),
  }),
  featureFlags,
  companyRole: z.enum(['OWNER', 'MEMBER']).nullish(),
  chatActivityVisible: bool.optional(),
  companySeatLocked: bool.optional(),
  deletionFactor: z.enum(['PHONE', 'PASSWORD', 'REAUTH', 'GOOGLE']).optional(),
  deletion: z.looseObject({ requestedAt: text, scheduledFor: text }).nullable(),
}) satisfies z.ZodType<MeResponse>;

const mediaLimit = z
  .looseObject({
    mimeTypes: z.array(text),
    maxBytes: z.number().positive(),
    maxDurationSeconds: z.number().nullable(),
  })
  .optional();

export const appConfigSchema = z.looseObject({
  minVersion: z.looseObject({ android: text.nullable(), ios: text.nullable() }),
  maintenance: bool,
  maintenanceMessage: text.nullable(),
  featureFlags,
  mediaLimits: z.looseObject({
    PROFILE_PHOTO: mediaLimit,
    CASTING_PHOTO: mediaLimit,
    SAMPLE_REEL: mediaLimit,
    SHOWREEL: mediaLimit,
    AUDITION: mediaLimit,
    KYC_DOC: mediaLimit,
    SELFIE: mediaLimit,
    VERIFICATION_DOC: mediaLimit,
    LOGO: mediaLimit,
    BANNER: mediaLimit,
    LISTING_REF: mediaLimit,
  }),
  support: z.looseObject({
    email: text,
    grievanceOfficer: z.looseObject({ name: text.optional(), email: text }).nullable(),
  }),
  links: z.looseObject({ website: text }),
}) satisfies z.ZodType<AppConfig>;

export function parseContract<T>(schema: z.ZodType<T>, payload: unknown): T {
  const result = schema.safeParse(payload);
  if (!result.success) throw new ApiError(502, { code: 'CONTRACT_MISMATCH' });
  return result.data;
}
