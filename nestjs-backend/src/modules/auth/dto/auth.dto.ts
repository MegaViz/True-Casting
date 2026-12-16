/** Zod request schemas for /api/auth and /api/v1/auth. */
import { z } from "zod";
import { PASSWORD_CONFIG } from "../../../config/password.config";

const email = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email({ error: "Valid email is required" }));

export const password = z
  .string()
  .min(
    PASSWORD_CONFIG.minLength,
    `Password must be at least ${PASSWORD_CONFIG.minLength} characters`,
  )
  .max(
    PASSWORD_CONFIG.maxLength,
    `Password cannot exceed ${PASSWORD_CONFIG.maxLength} characters`,
  )
  .regex(PASSWORD_CONFIG.complexityPattern, PASSWORD_CONFIG.complexity);

const username = z
  .string()
  .min(3, "Username must be 3-30 characters")
  .max(30, "Username must be 3-30 characters")
  .regex(
    /^[a-zA-Z0-9_.-]+$/,
    "Username may only contain letters, numbers, dots, dashes and underscores",
  );

const token = z.string().min(20, "Token is required").max(512);
const deviceId = z
  .string()
  .trim()
  .min(8)
  .max(64)
  .regex(/^[A-Za-z0-9._:-]+$/);
const refreshToken = z.string().min(20).max(512);
const accountType = z.enum(["TALENT", "COMPANY"]);

export const signUpSchema = z
  .object({
    email,
    password,
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().max(100).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    username: username.optional(),
  })
  .strict();
export type SignUpDto = z.infer<typeof signUpSchema>;

export const signInSchema = z
  .object({
    identifier: z.string().min(1).max(254).optional(),
    email: z.string().min(1).max(254).optional(),
    usernameOrEmail: z.string().min(1).max(254).optional(),
    password: z.string().min(1).max(PASSWORD_CONFIG.maxLength),
    deviceId: deviceId.optional(),
  })
  .strict()
  .refine((v) => v.identifier || v.email || v.usernameOrEmail, {
    message: "Email or username is required",
    path: ["identifier"],
  });
export type SignInDto = z.infer<typeof signInSchema>;

/** Only the username is answered; an email oracle would enumerate accounts. */
export const checkAccountSchema = z
  .object({
    email: z.string().max(254).optional(),
    username: username.optional(),
  })
  .strict();

/** Mobile clients send their refresh token in the body (X-Client: mobile). */
export const refreshSchema = z
  .object({ refreshToken: refreshToken.optional() })
  .strict();

export const verifyEmailSchema = z.object({ token }).strict();
export const emailOnlySchema = z.object({ email }).strict();
const sixDigits = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");
const recoveryCode = z.string().trim().min(8).max(32);

export const resetPasswordSchema = z
  .object({
    token,
    newPassword: password,
    /** Accounts with 2FA: an authenticator code or a recovery code (never an emailed code). */
    code: sixDigits.optional(),
    recoveryCode: recoveryCode.optional(),
  })
  .strict()
  .refine((v) => !(v.code && v.recoveryCode), {
    message: "Provide one of code or recoveryCode",
    path: ["code"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: password,
  })
  .strict();

export const otpRequestSchema = z
  .object({
    phone: z.string().trim().min(8).max(20),
    purpose: z.literal("LOGIN").default("LOGIN"),
    accountType: accountType.optional(),
    deviceId: deviceId.optional(),
    captchaToken: z.string().max(2048).optional(),
  })
  .strict();
export type OtpRequestDto = z.infer<typeof otpRequestSchema>;

const signupConsents = z
  .object({
    termsVersion: z.string().trim().min(1).max(32),
    privacyVersion: z.string().trim().min(1).max(32),
    whatsappOptIn: z.boolean().optional(),
  })
  .strict();

export const companyInviteToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const companyInviteAcceptSchema = z
  .object({
    token: companyInviteToken,
    phone: otpRequestSchema.shape.phone,
    code: z.string().regex(/^\d{6}$/),
    consents: signupConsents,
    deviceId,
  })
  .strict();
export type CompanyInviteAcceptDto = z.infer<typeof companyInviteAcceptSchema>;

export const otpVerifySchema = z
  .object({
    phone: z.string().trim().min(8).max(20),
    code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
    accountType: accountType.optional(),
    /** Reject existing accounts when verifying during explicit sign-up (`B_001`). */
    intent: z.enum(["SIGNUP", "SIGNIN"]).optional(),
    deviceId,
    /** Optional sign-up name persisted to Member + initial profile (`B_041`). */
    name: z.string().trim().min(1).max(120).optional(),
    /** Optional official work email captured during Company sign-up (`B_041`). */
    workEmail: email.optional(),
    /** Required when the number is new: versions of the accepted documents. */
    consents: signupConsents.optional(),
  })
  .strict();
export type OtpVerifyDto = z.infer<typeof otpVerifySchema>;

export const googleSignInSchema = z
  .object({
    idToken: z.string().min(20).max(4096),
    deviceId: deviceId.optional(),
    accountType: accountType.optional(),
    /** Optional override when Company sign-up captures full name on the form (`B_041`). */
    name: z.string().trim().min(1).max(120).optional(),
    /** Optional official work email captured during Company sign-up (`B_041`). */
    workEmail: email.optional(),
    consents: signupConsents.optional(),
  })
  .strict();
export type GoogleSignInDto = z.infer<typeof googleSignInSchema>;

export const mfaVerifySchema = z
  .object({
    mfaToken: z.string().min(20).max(2048),
    code: sixDigits.optional(),
    recoveryCode: recoveryCode.optional(),
    deviceId: deviceId.optional(),
  })
  .strict()
  .refine((v) => [v.code, v.recoveryCode].filter(Boolean).length === 1, {
    message: "Provide exactly one of code or recoveryCode",
    path: ["code"],
  });
export type MfaVerifyDto = z.infer<typeof mfaVerifySchema>;

export const totpConfirmSchema = z.object({ code: sixDigits }).strict();

export const mfaEmailSendSchema = z
  .object({ mfaToken: z.string().min(20).max(2048) })
  .strict();

/** Proof of a primary factor (password, else SMS code, else Google) plus the second factor when 2FA is on. */
export const reauthSchema = z
  .object({
    password: z.string().min(1).max(PASSWORD_CONFIG.maxLength).optional(),
    smsCode: sixDigits.optional(),
    googleIdToken: z.string().min(20).max(4096).optional(),
    code: sixDigits.optional(),
    recoveryCode: recoveryCode.optional(),
  })
  .strict()
  .refine((v) => !(v.code && v.recoveryCode), {
    message: "Provide one of code or recoveryCode",
    path: ["code"],
  });
export type ReauthDto = z.infer<typeof reauthSchema>;

export const emailChangeSchema = z.object({ newEmail: email }).strict();
export const emailChangeConfirmSchema = z.object({ code: sixDigits }).strict();

export const securityPolicySchema = z
  .object({ superAdminMfaRequired: z.boolean() })
  .strict();

export const mfaResetSchema = z
  .object({ reason: z.string().trim().min(5).max(500) })
  .strict();

export const authEventsQuerySchema = z
  .object({
    type: z.string().max(64).optional(),
    memberId: z.uuid().optional(),
    ip: z.string().max(64).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    cursor: z
      .string()
      .regex(/^\d{1,18}$/)
      .optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export const acceptInviteSchema = z
  .object({
    token,
    password,
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().max(100).default(""),
    username: username.optional(),
  })
  .strict();
export type AcceptInviteDto = z.infer<typeof acceptInviteSchema>;

export const sessionFamilyParam = z.uuid();
