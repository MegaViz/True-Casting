/**
 * Auth endpoint calls (`/api/auth/*` through the BFF). Session state lives in
 * `lib/auth-context.tsx`; these helpers only talk to the API.
 */
import { authApi } from "@/lib/api/client";
import type {
  AccountType,
  FirstFactorResult,
  MfaChallenge,
  MfaMethod,
  OtpRequestResult,
  SecurityOverview,
  SessionPayload,
  SignInResult,
  TotpSetup,
} from "@/lib/api/types";

export const authRequests = {
  companyInvite: (token: string) =>
    authApi.get<{ companyName: string; name: string; expiresAt: string }>(
      `/company-invites/${encodeURIComponent(token)}`,
      { auth: false },
    ),

  acceptCompanyInvite: (input: {
    token: string;
    phone: string;
    code: string;
    deviceId: string;
    consents: { termsVersion: string; privacyVersion: string };
  }) =>
    authApi.post<SessionPayload>("/company-invites/accept", input, {
      auth: false,
    }),
  requestOtp: (phone: string, deviceId: string) =>
    authApi.post<OtpRequestResult>(
      "/otp/request",
      { phone, purpose: "LOGIN", deviceId },
      { auth: false },
    ),

  verifyOtp: (input: {
    phone: string;
    code: string;
    deviceId: string;
    accountType?: AccountType;
    intent?: "SIGNUP" | "SIGNIN";
    name?: string;
    workEmail?: string;
    consents?: { termsVersion: string; privacyVersion: string };
  }) => authApi.post<FirstFactorResult>("/otp/verify", input, { auth: false }),

  /** Same response as /otp/verify. A new member needs accountType and consents. */
  google: (input: {
    idToken: string;
    deviceId: string;
    accountType?: AccountType;
    name?: string;
    workEmail?: string;
    consents?: { termsVersion: string; privacyVersion: string };
  }) => authApi.post<FirstFactorResult>("/google", input, { auth: false }),

  config: () =>
    authApi.get<{
      emailVerificationRequired: boolean;
      emailSignupEnabled: boolean;
      googleLogin: boolean;
      googleWebClientId: string | null;
    }>("/config", { auth: false }),

  signIn: (identifier: string, password: string, deviceId: string) =>
    authApi.post<SignInResult>(
      "/sign-in",
      { identifier, password, deviceId },
      { auth: false },
    ),

  verifyMfa: (input: {
    mfaToken: string;
    code?: string;
    recoveryCode?: string;
    deviceId: string;
  }) => authApi.post<SessionPayload>("/mfa/verify", input, { auth: false }),

  /** Replaces the emailed sign-in code of an open challenge. */
  sendMfaEmail: (mfaToken: string) =>
    authApi.post<{ resendAfter: number; emailHint: string }>(
      "/mfa/email/send",
      { mfaToken },
      { auth: false },
    ),

  security: () => authApi.get<SecurityOverview>("/security"),

  /** Primary factor (password, SMS code or Google) plus the second factor when 2FA is on. */
  reauth: (input: {
    password?: string;
    smsCode?: string;
    googleIdToken?: string;
    code?: string;
    recoveryCode?: string;
  }) => authApi.post<{ reauthFresh: true }>("/reauth", input),

  reauthEmailCode: () =>
    authApi.post<{ expiresIn: number; resendAfter: number; emailHint: string }>(
      "/reauth/email-code",
    ),

  totpSetup: () => authApi.post<TotpSetup>("/mfa/totp/setup"),

  totpConfirm: (code: string) =>
    authApi.post<{ recoveryCodes: string[] }>("/mfa/totp/confirm", { code }),

  emailSetup: () =>
    authApi.post<{ emailHint: string; resendAfter: number; expiresIn: number }>(
      "/mfa/email/setup",
    ),

  emailConfirm: (code: string) =>
    authApi.post<{ recoveryCodes: string[] }>("/mfa/email/confirm", { code }),

  newRecoveryCodes: () =>
    authApi.post<{ recoveryCodes: string[] }>("/mfa/recovery-codes"),

  disableMfa: () => authApi.post<{ method: null }>("/mfa/disable"),

  changeEmail: (newEmail: string) =>
    authApi.post<{ expiresIn: number }>("/email/change", { newEmail }),

  confirmEmail: (code: string) =>
    authApi.post<{ email: string }>("/email/confirm", { code }),

  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    authApi.post<void>("/change-password", input),

  acceptInvite: (input: {
    token: string;
    password: string;
    firstName: string;
    lastName?: string;
    username?: string;
  }) =>
    authApi.post<SessionPayload>("/staff/accept-invite", input, {
      auth: false,
    }),

  requestPasswordReset: (email: string) =>
    authApi.post<void>("/request-password-reset", { email }, { auth: false }),

  /** Accounts with 2FA also send an authenticator `code` or a `recoveryCode`. */
  resetPassword: (input: {
    token: string;
    newPassword: string;
    code?: string;
    recoveryCode?: string;
  }) =>
    authApi.post<{ surface: "STAFF" | "MEMBER" }>("/reset-password", input, {
      auth: false,
    }),

  verifyEmail: (token: string) =>
    authApi.post<void>("/verify-email", { token }, { auth: false }),

  resendVerification: (email: string) =>
    authApi.post<void>("/resend-verification", { email }, { auth: false }),

  signOut: () => authApi.post<void>("/sign-out", {}, { auth: false }),

  revokeAll: () => authApi.post<void>("/revoke-all"),
};

export function isMfaChallenge(result: SignInResult): result is MfaChallenge {
  return "mfaRequired" in result && result.mfaRequired === true;
}

export type { MfaMethod };
