/**
 * Typed API errors. Clients switch on `error.code` only (docs/ERRORS.md):
 * messages from the server are localised defaults that may change, so the UI
 * maps known codes to its own copy and a follow-up action.
 */

export interface ApiErrorBody {
  code?: string;
  message?: string;
  requestId?: string;
  details?: Record<string, unknown>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    body: ApiErrorBody,
    options?: { retryAfterSeconds?: number },
  ) {
    super(body.message || messageForCode(body.code) || "Request failed");
    this.name = "ApiError";
    this.status = status;
    this.code = body.code || codeForStatus(status);
    this.requestId = body.requestId;
    this.details = body.details;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }

  /** Per-field validation messages (`VALIDATION_ERROR` details). */
  get fieldErrors(): Record<string, string> {
    if (!this.details) return {};
    return Object.fromEntries(
      Object.entries(this.details).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function hasCode(error: unknown, ...codes: string[]): boolean {
  return isApiError(error) && codes.includes(error.code);
}

export function codeForStatus(status: number): string {
  if (status === 0) return "NETWORK_ERROR";
  if (status === 400) return "BAD_REQUEST";
  if (status === 401) return "AUTH_REQUIRED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 408) return "TIMEOUT";
  if (status === 409) return "CONFLICT";
  if (status === 413) return "PAYLOAD_TOO_LARGE";
  if (status === 422) return "VALIDATION_ERROR";
  if (status === 429) return "RATE_LIMITED";
  if (status === 502 || status === 503 || status === 504)
    return "BACKEND_UNAVAILABLE";
  if (status >= 500) return "INTERNAL_ERROR";
  return "REQUEST_FAILED";
}

/** UI copy for the codes the portal and admin panel handle explicitly. */
const MESSAGES: Record<string, string> = {
  NETWORK_ERROR:
    "Can't reach the server. Check your internet connection and try again.",
  TIMEOUT:
    "The server is taking too long to respond. Check your connection and try again.",
  BACKEND_UNAVAILABLE:
    "True Casting is temporarily unavailable. Please try again in a few minutes.",
  PAYLOAD_TOO_LARGE:
    "This is too large to send. Shorten the text or choose a smaller file.",
  INTERNAL_ERROR:
    "Something went wrong on our side. Please try again in a moment.",
  RATE_LIMITED: "You're going a bit fast. Wait a moment and try again.",
  MAINTENANCE:
    "True Casting is down for scheduled maintenance. Please try again later.",
  DB_BUSY: "We're busy right now. Please try again in a few seconds.",
  VALIDATION_ERROR:
    "Some details need fixing. Check the highlighted fields and try again.",
  NOT_FOUND:
    "We couldn't find that. It may have been removed, or the link may be wrong.",
  CONFLICT: "This changed or already exists. Refresh the page and try again.",
  DUPLICATE_KEY:
    "This already exists. Check for an existing entry before adding a new one.",
  BAD_REQUEST:
    "We couldn't process this request. Refresh the page and try again.",
  INVALID_JSON:
    "We couldn't process this request. Refresh the page and try again.",
  REQUEST_FAILED: "That didn't work. Please try again.",
  VERSION_CONFLICT:
    "This record was changed elsewhere. Reload to get the latest version.",
  INVALID_TRANSITION: "This action is not allowed in the current state.",
  FEATURE_DISABLED: "This feature is not available right now.",
  AUTH_REQUIRED: "Your session has expired. Please sign in to continue.",
  SESSION_INVALID: "Your session has ended. Please sign in again.",
  FORBIDDEN:
    "You don't have permission to do this. Ask an admin if you think you should.",
  ACCOUNT_SUSPENDED: "Your account is suspended. You can view but not change.",
  ACCOUNT_BLOCKED: "Your account has been blocked.",
  ACCOUNT_TYPE_REQUIRED: "This action is not available for your account type.",
  ACCOUNT_TYPE_MISMATCH:
    "This number is registered with a different account type. Sign in instead.",
  COMPANY_NOT_VERIFIED:
    "Your business verification is pending. Publishing and chats unlock once our team approves it.",
  CONSENT_REQUIRED: "Accept the terms and privacy policy to continue.",
  PHONE_INVALID: "Enter a valid Indian mobile number.",
  PHONE_LOGIN_DISABLED: "Phone sign-in is not available yet.",
  OTP_INVALID: "The code is incorrect or has expired.",
  OTP_TOO_MANY_ATTEMPTS: "Too many incorrect codes. Request a new code.",
  MFA_REQUIRED: "Set up two-factor authentication to continue.",
  MFA_TOKEN_INVALID: "The sign-in step expired. Sign in again.",
  MFA_CODE_INVALID:
    "The code is incorrect or already used. If it is an authenticator code, wait for the next one and check your phone's time is set automatically.",
  REAUTH_REQUIRED: "Confirm it is you to continue.",
  MFA_LOCKED: "Too many incorrect codes. Try again later.",
  MFA_METHOD_MISMATCH: "This account uses a different verification method.",
  MFA_METHOD_NOT_ALLOWED: "Your account must use an authenticator app.",
  MFA_REQUIRED_BY_POLICY:
    "Two-factor authentication is mandatory for your account.",
  MFA_SETUP_EXPIRED: "Setup expired. Start again.",
  EMAIL_REQUIRED: "Add and verify an email first.",
  RESET_SECOND_FACTOR_REQUIRED:
    "Enter your authenticator code or a recovery code.",
  INVITE_INVALID: "This invitation is invalid or has expired.",
  STAFF_IDLE_TIMEOUT: "You were signed out after inactivity.",
  NOT_STAFF_ACCOUNT: "This account is not a staff account.",
  STAFF_SIGN_IN_REQUIRED: "Staff accounts sign in on the admin panel.",
  INVALID_CREDENTIALS: "The email or password is incorrect.",
  ACCOUNT_LOCKED: "Too many failed attempts. Try again later.",
  CSRF_ORIGIN_BLOCKED: "This request was blocked for your security.",
  INSUFFICIENT_CREDITS: "You do not have enough credits.",
  KYC_NOT_APPROVED:
    "You can apply once our team approves your ID. Reviews usually take up to 24 hours.",
  KYC_REQUIRED:
    "The talent must complete KYC before being selected for paid work.",
  PURCHASES_DISABLED: "Purchases are not available yet.",
  WORK_EMAIL_CODE_INVALID: "The verification code is incorrect or expired.",
  GSTIN_INVALID: "The GSTIN is not valid.",
  GSTIN_TAKEN: "This GSTIN is already verified for another company.",
  VERIFICATION_ALREADY_OPEN: "A verification request is already under review.",
  LISTING_INCOMPLETE: "The listing is missing required details.",
  LISTING_NOT_EDITABLE: "This listing can no longer be edited.",
  THREAD_CLOSED: "This conversation is closed.",
  MEMBER_BLOCKED: "You cannot interact with this member.",
  REPORT_ALREADY_OPEN: "You already reported this.",
  INVOICE_NOT_READY: "The invoice is not ready yet. Try again in a minute.",
  SUBSCRIPTION_ACTIVE: "You already have an active subscription.",
  NO_ACTIVE_SUBSCRIPTION: "You have no active subscription.",
  LAST_ADMIN: "At least one active Admin must remain.",
  CANNOT_MODIFY_SELF: "You cannot change your own staff account this way.",
  MEDIA_MIME_NOT_ALLOWED: "This file type is not allowed.",
  MEDIA_TOO_LARGE: "The file is too large.",
  IDEMPOTENCY_MISMATCH: "This request conflicts with an earlier one.",
  REQUEST_IN_PROGRESS: "The same request is still being processed.",
  PROFILE_GONE: "This account has been deleted.",
  HANDLE_INVALID:
    "Use 3 to 30 lowercase letters, numbers, dots or underscores. Start and end with a letter or number.",
  HANDLE_RESERVED: "This handle isn't allowed. Try another one.",
  HANDLE_TAKEN: "This handle is taken. Try another one.",
  HANDLE_CHANGE_TOO_SOON: "You can change your handle once every 30 days.",
  LINK_LIMIT_REACHED: "You can add up to 10 links of this kind.",
  ROLE_HAS_APPLICANTS:
    "This role has applicants, so it cannot be removed or changed to a child role.",
  UNLOCK_PRICE_CHANGED: "The price changed. Check the new price and try again.",
  ALREADY_INVITED: "You already invited or messaged this talent for this post.",
  INVITATION_NOT_FOUND: "This invitation was not found.",
  INVITATION_CLOSED: "This invitation is no longer open.",
  PLAN_REQUIRED: "Your current plan does not include this.",
  SUPPORT_LIMIT_REACHED:
    "You have 5 open conversations. Wait for a reply or close one first.",
  APPEAL_NOT_AVAILABLE:
    "An appeal is open already, or your account is not suspended.",
  GOOGLE_LOGIN_DISABLED: "Google sign-in is not available right now.",
  GOOGLE_TOKEN_INVALID: "Google sign-in did not complete. Please try again.",
  GOOGLE_EMAIL_CONFLICT:
    "An account with this email exists but the email is not verified. Sign in with your phone instead.",
  SOCIAL_ACCOUNT_TAKEN: "This account is already connected to another profile.",
  SOCIAL_CONNECT_FAILED: "The account could not be connected. Try again.",
  COMPANY_OWNER_REQUIRED: "Only the company owner can do this.",
  COMPANY_SEAT_LOCKED:
    "Your seat is locked because the plan has fewer seats. Contact your company admin.",
  SEAT_LIMIT_REACHED: "All seats are taken. Upgrade the plan to add people.",
  ALREADY_REGISTERED: "This phone number already has an account.",
  LISTING_NOT_LIVE: "This post is not live.",
};

export function messageForCode(code: string | undefined): string | undefined {
  return code ? MESSAGES[code] : undefined;
}

/** Wait time from the Retry-After header or the error body (OTP limits send it there). */
export function retryAfterOf(error: ApiError): number {
  return (
    error.retryAfterSeconds || Number(error.details?.retryAfterSeconds) || 0
  );
}

const DEFAULT_FALLBACK =
  "That did not go through. Check your connection and try again.";

/** User-facing message: our copy for known codes, else the server message. */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one ordered chain of error families
export function errorMessage(
  error: unknown,
  fallback = DEFAULT_FALLBACK,
): string {
  if (isApiError(error)) {
    if (error.code === "VALIDATION_ERROR") {
      const first = Object.values(error.fieldErrors)[0];
      if (first) return first;
    }
    if (error.code === "RATE_LIMITED") {
      const seconds = retryAfterOf(error);
      if (seconds > 0)
        return `Too many requests. Try again in ${seconds >= 120 ? `${Math.ceil(seconds / 60)} minutes` : `${seconds} seconds`}.`;
    }
    if (error.code === "MFA_LOCKED") {
      const seconds = Number(error.details?.retryAfterSeconds);
      if (seconds > 0)
        return `Too many incorrect codes. Try again in ${seconds >= 120 ? `${Math.ceil(seconds / 60)} minutes` : `${seconds} seconds`}.`;
    }
    return messageForCode(error.code) ?? error.message ?? fallback;
  }
  if (error instanceof Error) {
    // Browser fetch failures and aborts never become ApiErrors on some paths.
    if (error.name === "AbortError" || error.name === "TimeoutError")
      return MESSAGES.TIMEOUT;
    if (
      error instanceof TypeError &&
      /fetch|network|load failed/i.test(error.message)
    )
      return MESSAGES.NETWORK_ERROR;
    // Runtime errors (TypeError, SyntaxError...) are bugs: log them, never show them.
    if (
      error instanceof TypeError ||
      error instanceof SyntaxError ||
      error instanceof RangeError ||
      error instanceof ReferenceError
    ) {
      // biome-ignore lint/suspicious/noConsole: technical detail stays in the console, not the UI
      console.error(error);
      // A page bug is not the user's connection (QA B_035).
      return fallback === DEFAULT_FALLBACK
        ? "Something went wrong on this page. Reload it and try again."
        : fallback;
    }
    if (error.message) return error.message;
  }
  return fallback;
}

/** Retrying these is pointless: they are decisions, not transient failures. */
export function isRetryable(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return (
    error.code === "NETWORK_ERROR" ||
    error.code === "TIMEOUT" ||
    error.code === "BACKEND_UNAVAILABLE" ||
    error.code === "DB_BUSY" ||
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504
  );
}
