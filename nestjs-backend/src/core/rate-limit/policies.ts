/**
 * Rate-limit policy catalogue (docs/BACKEND_ARCHITECTURE.md §5.5).
 *
 * `key` decides what a policy counts:
 *  - ip:           client IP (pre-auth guard)
 *  - ipIdentifier: client IP + the sign-in identifier in the body (pre-auth guard)
 *  - member:       the authenticated member (MemberRateLimitGuard, after auth)
 *  - custom:       consumed explicitly by a service with its own key (OTP phone/device)
 * A policy may have several windows; all must pass.
 */
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type RateLimitKeyKind = "ip" | "ipIdentifier" | "member" | "custom";

export interface RateLimitWindow {
  windowMs: number;
  limit: number;
}

export interface RateLimitPolicy {
  key: RateLimitKeyKind;
  windows: readonly RateLimitWindow[];
  /** Refuse the request when Redis is unavailable (abuse-sensitive flows). */
  failClosed?: boolean;
}

const policy = (
  key: RateLimitKeyKind,
  windows: RateLimitWindow[],
  failClosed = false,
): RateLimitPolicy => ({ key, windows, failClosed });

export const RATE_LIMIT_POLICIES = {
  // Applied to every request (see the guards).
  global: policy("ip", [{ windowMs: MINUTE, limit: 300 }]),
  globalBearerIp: policy("ip", [{ windowMs: MINUTE, limit: 1_200 }]),
  globalMember: policy("member", [{ windowMs: MINUTE, limit: 600 }]),

  // Existing auth policies (names unchanged).
  signIn: policy("ipIdentifier", [{ windowMs: 15 * MINUTE, limit: 10 }], true),
  signInBurst: policy("ip", [{ windowMs: 15 * MINUTE, limit: 50 }], true),
  signUp: policy("ip", [{ windowMs: HOUR, limit: 20 }]),
  refresh: policy("ip", [{ windowMs: 15 * MINUTE, limit: 300 }]),
  emailAction: policy("ipIdentifier", [{ windowMs: HOUR, limit: 5 }], true),
  tokenRedeem: policy("ip", [{ windowMs: 15 * MINUTE, limit: 10 }], true),

  // Forgot password and 2FA (context/plans/auth-security.md 4.9).
  passwordResetIp: policy("ip", [{ windowMs: HOUR, limit: 10 }], true),
  passwordResetEmail: policy(
    "custom",
    [
      { windowMs: HOUR, limit: 3 },
      { windowMs: DAY, limit: 6 },
    ],
    true,
  ),
  mfaEmailSend: policy(
    "custom",
    [
      { windowMs: 30 * SECOND, limit: 1 },
      { windowMs: HOUR, limit: 5 },
      { windowMs: DAY, limit: 10 },
    ],
    true,
  ),
  reauth: policy("member", [{ windowMs: 15 * MINUTE, limit: 10 }], true),
  mfaManage: policy("member", [{ windowMs: HOUR, limit: 20 }], true),
  emailChange: policy("member", [{ windowMs: HOUR, limit: 5 }], true),
  availability: policy("ip", [{ windowMs: 15 * MINUTE, limit: 30 }]),
  /** Live handle availability while typing (debounced by clients). */
  handleCheck: policy("ip", [{ windowMs: 15 * MINUTE, limit: 300 }]),

  // Phone OTP (custom keys are consumed by OtpService).
  otpRequestIp: policy("ip", [{ windowMs: HOUR, limit: 20 }], true),
  otpRequestPhone: policy(
    "custom",
    [
      { windowMs: 30 * SECOND, limit: 1 },
      { windowMs: HOUR, limit: 5 },
      { windowMs: DAY, limit: 10 },
    ],
    true,
  ),
  otpRequestDevice: policy("custom", [{ windowMs: DAY, limit: 10 }], true),
  otpVerifyIp: policy("ip", [{ windowMs: HOUR, limit: 60 }], true),
  otpVerifyPhone: policy("custom", [{ windowMs: HOUR, limit: 20 }], true),
  googleSignIn: policy("ip", [{ windowMs: 15 * MINUTE, limit: 30 }], true),
  companyInvite: policy("member", [{ windowMs: DAY, limit: 20 }], true),
  mfaVerify: policy("ip", [{ windowMs: 15 * MINUTE, limit: 20 }], true),
  workEmailCode: policy("member", [{ windowMs: HOUR, limit: 5 }]),

  // Marketplace (per member).
  memberWrite: policy("member", [{ windowMs: MINUTE, limit: 120 }]),
  apply: policy("member", [
    { windowMs: HOUR, limit: 30 },
    { windowMs: DAY, limit: 100 },
  ]),
  unlock: policy("member", [{ windowMs: HOUR, limit: 60 }]),
  chatSend: policy("member", [
    { windowMs: 10 * SECOND, limit: 20 },
    { windowMs: HOUR, limit: 600 },
  ]),
  chatJoin: policy("member", [{ windowMs: MINUTE, limit: 60 }]),
  /** E2EE: device registration and key-package uploads. */
  e2eeWrite: policy("member", [
    { windowMs: MINUTE, limit: 30 },
    { windowMs: DAY, limit: 500 },
  ]),
  /** E2EE: key-package claims drain other devices' pools, so they are tight. */
  e2eeClaim: policy("member", [
    { windowMs: MINUTE, limit: 20 },
    { windowMs: DAY, limit: 300 },
  ]),
  e2eeCommit: policy("member", [{ windowMs: MINUTE, limit: 30 }]),
  search: policy("member", [{ windowMs: MINUTE, limit: 60 }]),
  uploadInit: policy("member", [{ windowMs: HOUR, limit: 30 }]),
  report: policy("member", [{ windowMs: DAY, limit: 20 }]),
  purchase: policy("member", [{ windowMs: HOUR, limit: 20 }]),
  export: policy("member", [{ windowMs: DAY, limit: 3 }]),
  companyExport: policy("member", [{ windowMs: DAY, limit: 20 }]),
  supportOpen: policy("member", [{ windowMs: DAY, limit: 5 }]),
  supportSend: policy("member", [
    { windowMs: MINUTE, limit: 20 },
    { windowMs: DAY, limit: 200 },
  ]),
  adminWrite: policy("member", [{ windowMs: MINUTE, limit: 120 }]),

  // Public endpoints.
  contact: policy("ip", [{ windowMs: HOUR, limit: 5 }]),
  publicRead: policy("ip", [{ windowMs: MINUTE, limit: 120 }]),
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitPolicyName = keyof typeof RATE_LIMIT_POLICIES;

/** Health, metrics and provider webhooks are not rate limited by the app. */
export const RATE_LIMIT_EXCLUDED_PATHS = new Set([
  "/health",
  "/livez",
  "/readyz",
  "/metrics",
  "/api/v1/health",
]);
export const RATE_LIMIT_EXCLUDED_PREFIXES = ["/api/v1/webhooks/"];
