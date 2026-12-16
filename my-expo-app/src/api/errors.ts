import i18n from '@/i18n';

/**
 * Typed API errors. The app decides by `error.code` only (docs/ERRORS.md);
 * the server message is already localised (Accept-Language), so it is the
 * fallback copy. The map below overrides codes the app explains differently.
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

  constructor(status: number, body: ApiErrorBody, options?: { retryAfterSeconds?: number }) {
    super(body.message || 'Request failed');
    this.name = 'ApiError';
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
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      )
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
  if (status === 0) return 'NETWORK_ERROR';
  if (status === 400) return 'BAD_REQUEST';
  if (status === 401) return 'AUTH_REQUIRED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 408) return 'TIMEOUT';
  if (status === 409) return 'CONFLICT';
  if (status === 413) return 'PAYLOAD_TOO_LARGE';
  if (status === 422) return 'VALIDATION_ERROR';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 502 || status === 503 || status === 504) return 'BACKEND_UNAVAILABLE';
  if (status >= 500) return 'INTERNAL_ERROR';
  return 'REQUEST_FAILED';
}

/** App copy for codes that need mobile-specific wording or have no server body. */
const MESSAGES: Record<string, string> = {
  NETWORK_ERROR: "Can't reach the server. Check your internet connection and try again.",
  TIMEOUT: 'The server is taking too long to respond. Check your connection and try again.',
  INTERNAL_ERROR: 'Something went wrong on our side. Please try again in a moment.',
  CONTRACT_MISMATCH: 'The server returned an unexpected response. Please try again in a moment.',
  MAINTENANCE: 'True Casting is down for scheduled maintenance. Please try again later.',
  SESSION_INVALID: 'Your session has ended. Please sign in again.',
  REFRESH_EXPIRED: 'Your session has expired. Please sign in again.',
  REFRESH_REUSED: 'For your security you were signed out. Please sign in again.',
  ACCOUNT_TYPE_MISMATCH:
    'This number is registered with a different account type. Sign in with the role you chose before.',
  PHONE_LOGIN_DISABLED: 'Phone sign-in is not available yet. Please try again later.',
  PHONE_INVALID: 'Enter a valid mobile number.',
  OTP_INVALID: 'The verification code is incorrect. Please check and try again.',
  OTP_TOO_MANY_ATTEMPTS: 'Too many incorrect codes. Please request a new code.',
  GSTIN_INVALID: 'Enter a valid 15-character GSTIN.',
  GSTIN_TAKEN: 'This GSTIN is already registered with another company.',
  VERIFICATION_ALREADY_OPEN: 'A verification request is already under review.',
  LISTING_INCOMPLETE: 'Please complete all required listing fields before submitting.',
  LISTING_NOT_EDITABLE: 'This listing cannot be edited in its current status.',
  MEDIA_MIME_NOT_ALLOWED: 'This file format is not supported.',
  MEDIA_TOO_LARGE: 'This file is too large. Please choose a smaller file.',
  KYC_REQUIRED: 'ID verification is needed before selection for paid work.',
  KYC_NOT_APPROVED:
    'You can apply once our team approves your ID. Reviews usually take up to 24 hours.',
  COMPANY_NOT_VERIFIED:
    'Your business verification is pending. Publishing and chats unlock once our team approves it.',
  CHAT_NOT_STARTED: 'Brands and producers start the chat. You can reply once they message you.',
  INSUFFICIENT_CREDITS: 'Not enough credits. Buy credits on the True Casting website.',
  PURCHASES_DISABLED: 'Purchases are not available in the app. Use the True Casting website.',
  GOOGLE_LOGIN_DISABLED: 'Google sign-in is not available right now.',
  GOOGLE_TOKEN_INVALID: 'Google sign-in failed. Please try again.',
  GOOGLE_EMAIL_CONFLICT: 'Verify your email on your existing account before using Google.',
  SOCIAL_ACCOUNT_TAKEN: 'This social account is already connected.',
  SOCIAL_CONNECT_FAILED: 'Could not connect this account. Please try again.',
  COMPANY_OWNER_REQUIRED: 'Only the company admin can do this.',
  COMPANY_SEAT_LOCKED: 'Contact your company admin to restore your access.',
  SEAT_LIMIT_REACHED: 'All seats are in use or reserved by open invites.',
  ALREADY_REGISTERED: 'This phone number is already registered.',
  PROFILE_GONE: 'This account has been deleted.',
  HANDLE_INVALID:
    'Use 3 to 30 lowercase letters, numbers, dots or underscores. Start and end with a letter or number.',
  HANDLE_RESERVED: "This handle isn't allowed. Try another one.",
  HANDLE_TAKEN: 'This handle is taken. Try another one.',
  HANDLE_CHANGE_TOO_SOON: 'You can change your handle once every 30 days.',
  LINK_LIMIT_REACHED: 'You can add up to 10 links of this kind.',
  ROLE_HAS_APPLICANTS: 'This role has applicants and cannot be removed or changed this way.',
  INVITATION_NOT_FOUND: 'This invitation is unavailable.',
  INVITATION_CLOSED: 'This invitation is no longer open.',
  ALREADY_INVITED: 'This talent already has an invitation or application for this post.',
  UNLOCK_PRICE_CHANGED: 'The unlock price changed. Review the updated price and try again.',
  PLAN_REQUIRED: 'Your current plan does not include this.',
  SUPPORT_LIMIT_REACHED: 'You have reached the limit for open support conversations.',
  APPEAL_NOT_AVAILABLE: 'An appeal is unavailable for this account right now.',
  REAUTH_REQUIRED: 'Confirm it is you to continue.',
  MFA_CODE_INVALID:
    'The code is incorrect or already used. For an authenticator code, wait for the next one.',
  MFA_TOKEN_INVALID: 'This sign-in step expired. Please sign in again.',
  MFA_LOCKED: 'Too many incorrect codes. Try again later.',
  MFA_METHOD_MISMATCH: 'This account uses a different verification method.',
  MFA_METHOD_NOT_ALLOWED: 'Your account must use an authenticator app.',
  MFA_REQUIRED_BY_POLICY: 'Two-factor authentication is mandatory for your account.',
  MFA_SETUP_EXPIRED: 'Setup expired. Start again.',
  EMAIL_REQUIRED: 'Add and verify an email first.',
  INVALID_CREDENTIALS: 'The email or password is incorrect.',
  ACCOUNT_LOCKED: 'Too many failed attempts. Try again later.',
};

/**
 * Used only when the response carried no message (proxy errors, empty bodies):
 * the server's own message is already localised and wins otherwise.
 */
const STATUS_MESSAGES: Record<string, string> = {
  BACKEND_UNAVAILABLE:
    'True Casting is temporarily unavailable. Please try again in a few minutes.',
  AUTH_REQUIRED: 'Your session has expired. Please sign in to continue.',
  FORBIDDEN: "You don't have permission to do this.",
  NOT_FOUND: "We couldn't find that. It may have been removed.",
  CONFLICT: 'This changed or already exists. Refresh and try again.',
  VALIDATION_ERROR: 'Some details need fixing. Check the highlighted fields and try again.',
  BAD_REQUEST: "We couldn't process this request. Please try again.",
  PAYLOAD_TOO_LARGE: 'This is too large to send. Choose a smaller file or shorten the text.',
  RATE_LIMITED: "You're going a bit fast. Wait a moment and try again.",
  DB_BUSY: "We're busy right now. Please try again in a few seconds.",
};

/** User-facing message: app copy for known codes, else the (localised) server message. */
export function errorMessage(
  error: unknown,
  fallback = 'That did not go through. Check your connection and try again.'
): string {
  if (isApiError(error)) {
    if (error.code === 'VALIDATION_ERROR') {
      const first = Object.values(error.fieldErrors)[0];
      if (first) return first;
    }
    if (error.code === 'RATE_LIMITED' && error.retryAfterSeconds) {
      return i18n.t('Too many attempts. Try again in {{seconds}} s.', {
        seconds: error.retryAfterSeconds,
      });
    }
    const own = MESSAGES[error.code];
    if (own) return i18n.t(own);
    if (error.message && error.message !== 'Request failed') return error.message;
    return i18n.t(STATUS_MESSAGES[error.code] ?? fallback);
  }
  if (error instanceof Error) {
    // fetch() failures and aborts that never became ApiErrors.
    if (error.name === 'AbortError' || error.name === 'TimeoutError')
      return i18n.t(MESSAGES.TIMEOUT!);
    if (error instanceof TypeError && /network request failed|fetch/i.test(error.message))
      return i18n.t(MESSAGES.NETWORK_ERROR!);
    // Runtime errors are bugs: keep them in the log, never on screen.
    if (
      error instanceof TypeError ||
      error instanceof SyntaxError ||
      error instanceof RangeError ||
      error instanceof ReferenceError
    ) {
      console.error(error);
      return i18n.t(fallback);
    }
    if (error.message) return error.message;
  }
  return i18n.t(fallback);
}

/** Codes meaning the session is gone: sign out with the message. */
export const SESSION_END_CODES = new Set([
  'SESSION_INVALID',
  'ACCOUNT_DELETED',
  'ACCOUNT_BLOCKED',
  'REFRESH_MISSING',
  'REFRESH_INVALID',
  'REFRESH_EXPIRED',
  'REFRESH_REUSED',
]);

/** Transient failures worth retrying automatically. */
export function isRetryable(error: unknown): boolean {
  if (!isApiError(error) || error.code === 'CONTRACT_MISMATCH') return false;
  return (
    error.code === 'NETWORK_ERROR' ||
    error.code === 'TIMEOUT' ||
    error.code === 'BACKEND_UNAVAILABLE' ||
    error.code === 'DB_BUSY' ||
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504
  );
}
