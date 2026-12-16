/**
 * Error-code catalogue (docs/ERRORS.md). Clients switch on `code` only; the
 * message is a human default that the exception filter may localise.
 */
export const ERROR_CODES = {
  // Platform
  VALIDATION_ERROR: [
    422,
    "Some details need fixing. Check the highlighted fields and try again.",
  ],
  NOT_FOUND: [
    404,
    "We couldn't find that. It may have been removed, or the link may be wrong.",
  ],
  RATE_LIMITED: [429, "You're going a bit fast. Wait a moment and try again."],
  IDEMPOTENCY_KEY_REQUIRED: [
    400,
    "An Idempotency-Key header (UUID) is required",
  ],
  IDEMPOTENCY_MISMATCH: [
    409,
    "This Idempotency-Key was used with a different request",
  ],
  REQUEST_IN_PROGRESS: [409, "An identical request is still being processed"],
  INVALID_TRANSITION: [409, "This action is not allowed in the current state"],
  VERSION_CONFLICT: [
    409,
    "Someone else changed this while you were editing. Reload to see the latest version, then try again.",
  ],
  DUPLICATE_KEY: [
    409,
    "This already exists. Check for an existing entry before adding a new one.",
  ],
  DB_BUSY: [503, "We're busy right now. Please try again in a few seconds."],
  MAINTENANCE: [
    503,
    "The service is under maintenance. Please try again later.",
  ],
  FEATURE_DISABLED: [
    403,
    "This feature isn't available right now. Please try again later.",
  ],
  UNSUBSCRIBE_LINK_INVALID: [400, "This unsubscribe link is not valid"],
  WEBHOOK_SIGNATURE_INVALID: [401, "Invalid webhook signature"],
  INTERNAL_ERROR: [
    500,
    "Something went wrong on our side. Please try again in a moment.",
  ],

  // Authentication and access
  ERROR: [400, "Username is required"],
  INVALID_CREDENTIALS: [401, "Invalid credentials"],
  INVALID_TOKEN: [400, "This link is invalid or has expired"],
  EMAIL_TAKEN: [409, "An account with this email already exists"],
  EMAIL_NOT_VERIFIED: [403, "Please verify your email before signing in"],
  ACCOUNT_LOCKED: [423, "Too many attempts. Try again later."],
  REFRESH_MISSING: [401, "No refresh token"],
  REFRESH_INVALID: [401, "Session is no longer valid"],
  REFRESH_EXPIRED: [401, "Session expired"],
  REFRESH_REUSED: [401, "Session is no longer valid"],
  INVALID_CURRENT_PASSWORD: [400, "Current password is incorrect"],
  AUTH_REQUIRED: [401, "Please sign in to continue."],
  SESSION_INVALID: [401, "Your session has ended. Please sign in again."],
  FORBIDDEN: [
    403,
    "You don't have permission to do this. Ask an admin if you think you should.",
  ],
  SIGNUP_DISABLED: [404, "Not found"],
  ACCOUNT_SUSPENDED: [403, "Your account is suspended"],
  ACCOUNT_BLOCKED: [403, "Your account has been blocked"],
  ACCOUNT_DELETED: [401, "This account no longer exists"],
  ACCOUNT_TYPE_REQUIRED: [
    403,
    "This action is not available for your account type",
  ],
  ACCOUNT_TYPE_MISMATCH: [
    409,
    "This phone number is registered with a different account type",
  ],
  COMPANY_NOT_VERIFIED: [403, "Your company must be verified first"],
  ONBOARDING_INCOMPLETE: [403, "Complete your profile first"],
  CONSENT_REQUIRED: [422, "You must accept the terms and privacy policy"],
  PHONE_INVALID: [422, "Enter a valid Indian mobile number"],
  PHONE_LOGIN_DISABLED: [403, "Phone sign-in is not available yet"],
  OTP_INVALID: [401, "The code is incorrect or has expired"],
  OTP_TOO_MANY_ATTEMPTS: [429, "Too many incorrect codes. Request a new code."],
  NEW_MEMBER_ACCOUNT_TYPE_REQUIRED: [
    422,
    "Choose talent or company to create your account",
  ],
  MFA_REQUIRED: [403, "Set up two-factor authentication to continue"],
  MFA_TOKEN_INVALID: [401, "The sign-in step expired. Sign in again."],
  MFA_CODE_INVALID: [401, "The authentication code is incorrect"],
  MFA_ALREADY_ENABLED: [409, "Two-factor authentication is already enabled"],
  MFA_NOT_SETUP: [409, "Start two-factor setup first"],
  REAUTH_REQUIRED: [403, "Confirm it is you to continue"],
  MFA_LOCKED: [423, "Too many incorrect codes. Try again later"],
  MFA_METHOD_MISMATCH: [
    409,
    "This account uses a different verification method",
  ],
  MFA_METHOD_NOT_ALLOWED: [409, "Your account must use an authenticator app"],
  MFA_REQUIRED_BY_POLICY: [
    409,
    "Two-factor authentication is mandatory for your account",
  ],
  MFA_SETUP_EXPIRED: [409, "Setup expired. Start again"],
  EMAIL_REQUIRED: [409, "Add and verify an email first"],
  RESET_SECOND_FACTOR_REQUIRED: [
    403,
    "Enter your authenticator or recovery code",
  ],
  INVITE_INVALID: [400, "This invitation is invalid or has expired"],
  STAFF_IDLE_TIMEOUT: [401, "Signed out after inactivity"],
  NOT_STAFF_ACCOUNT: [403, "This account is not a staff account."],
  STAFF_SIGN_IN_REQUIRED: [403, "Staff accounts sign in on the admin panel."],

  // Media
  MEDIA_NOT_FOUND: [404, "Media not found"],
  MEDIA_KIND_NOT_ALLOWED: [403, "You cannot upload this kind of media"],
  MEDIA_MIME_NOT_ALLOWED: [422, "This file type is not allowed"],
  MEDIA_TOO_LARGE: [422, "The file is too large"],
  MEDIA_NOT_READY: [409, "The media is not ready yet"],
  MEDIA_UPLOAD_INCOMPLETE: [409, "The upload is not complete"],
  MEDIA_INVALID_STATE: [
    409,
    "The upload cannot be changed in its current state",
  ],

  // Profiles
  PROFILE_NOT_FOUND: [404, "Profile not found"],
  TALENT_NOT_FOUND: [404, "Talent not found"],
  GUARDIAN_DETAILS_REQUIRED: [
    422,
    "Guardian details are required for members under 18",
  ],
  SLOT_INVALID: [422, "This media slot or position is not allowed"],
  LINK_LIMIT_REACHED: [409, "You can add up to 10 links of this kind"],
  PROFILE_GONE: [410, "This account has been deleted"],
  HANDLE_INVALID: [
    422,
    "Use 3 to 30 lowercase letters, numbers, dots or underscores. Start and end with a letter or number.",
  ],
  HANDLE_RESERVED: [422, "This handle isn't allowed. Try another one."],
  HANDLE_TAKEN: [409, "This handle is taken. Try another one."],
  HANDLE_CHANGE_TOO_SOON: [
    409,
    "You can change your handle once every 30 days.",
  ],
  WORK_EMAIL_NOT_SET: [409, "Add a work email first"],
  WORK_EMAIL_CODE_INVALID: [
    401,
    "The verification code is incorrect or has expired",
  ],

  // Verification, KYC, guardian
  GSTIN_INVALID: [422, "The GSTIN is not valid"],
  GSTIN_TAKEN: [409, "This GSTIN is already verified for another company"],
  ID_NUMBER_INVALID: [422, "The ID number is not valid"],
  VERIFICATION_ALREADY_OPEN: [
    409,
    "A verification request is already under review",
  ],
  ALREADY_VERIFIED: [409, "Already verified"],
  REASON_REQUIRED: [422, "A reason is required"],
  KYC_SUBMISSION_REQUIRED: [409, "Required KYC submissions are missing"],
  KYC_ALREADY_PENDING: [409, "A KYC submission is already pending review"],
  GUARDIAN_CONSENT_REQUIRED: [403, "Guardian consent must be approved first"],
  NOT_A_MINOR: [409, "This profile does not belong to a minor"],
  STILL_A_MINOR: [409, "The talent is still under 18"],

  // Listings
  LISTING_NOT_FOUND: [404, "Listing not found"],
  LISTING_INCOMPLETE: [422, "The listing is missing required details"],
  LISTING_NOT_EDITABLE: [409, "This listing can no longer be edited"],
  LISTING_NOT_LIVE: [409, "This listing is not live"],
  ROLE_HAS_APPLICANTS: [
    409,
    "This role has applicants, so it cannot be removed or changed this way",
  ],
  APPLICATIONS_CLOSED: [409, "This listing no longer accepts applications"],

  // Applications and negotiation
  APPLICATION_NOT_FOUND: [404, "Application not found"],
  ALREADY_APPLIED: [409, "You have already applied"],
  ROLE_REQUIRED: [422, "Choose a role to apply for"],
  ROLE_NOT_ELIGIBLE: [403, "You are not eligible for this role"],
  DISCLOSURE_REQUIRED: [422, "You must accept the required disclosures"],
  AUDITION_REQUIRED: [422, "This role requires an audition video"],
  KYC_NOT_APPROVED: [
    403,
    "Your ID verification must be approved before you can apply",
  ],
  KYC_REQUIRED: [
    409,
    "The talent must complete KYC before being selected for paid work",
  ],
  NEGOTIATION_NOT_FOUND: [404, "Negotiation not found"],
  NEGOTIATION_PENDING: [409, "A negotiation is already pending"],

  // Chat and credits
  INSUFFICIENT_CREDITS: [402, "Not enough credits"],
  THREAD_NOT_FOUND: [404, "Conversation not found"],
  CHAT_NOT_STARTED: [403, "The company must send the first message"],
  THREAD_CLOSED: [409, "This conversation is closed"],
  E2EE_REQUIRED: [
    409,
    "This conversation is end-to-end encrypted. Update the app to send messages",
  ],
  E2EE_NOT_ENABLED: [409, "This conversation is not end-to-end encrypted"],
  E2EE_EPOCH_CONFLICT: [
    409,
    "The conversation keys changed. Sync and try again",
  ],
  E2EE_DEVICE_UNKNOWN: [404, "This encryption device is not registered"],
  E2EE_NOT_READY: [
    409,
    "Encryption cannot start yet: every participant needs an updated app",
  ],
  MEMBER_BLOCKED: [403, "You cannot interact with this member"],
  UNLOCK_PRICE_CHANGED: [
    409,
    "The price of this conversation changed. Check it and try again.",
  ],
  ALREADY_INVITED: [409, "You already invited or messaged this talent here"],
  INVITATION_NOT_FOUND: [404, "Invitation not found"],
  INVITATION_CLOSED: [409, "This invitation is no longer open"],
  PLAN_REQUIRED: [403, "Your current plan does not include this"],
  COMPANY_OWNER_REQUIRED: [403, "Only the company admin can do this"],
  COMPANY_SEAT_LOCKED: [
    403,
    "Your company workspace is unavailable. Contact your company admin.",
  ],
  SEAT_LIMIT_REACHED: [
    409,
    "All seats on this company plan are in use or reserved",
  ],
  ALREADY_REGISTERED: [409, "This phone number is already registered"],
  POST_LINK_NOT_ALLOWED: [
    422,
    "Only Instagram, YouTube and Facebook links are allowed",
  ],
  NOT_SELECTED: [409, "Available after the talent is selected"],
  AGREED_TERMS_NOT_FOUND: [404, "Agreed terms not found"],

  // Billing
  PURCHASES_DISABLED: [403, "Purchases are not available yet"],
  ITEM_NOT_FOUND: [404, "Item not found"],
  ORDER_NOT_FOUND: [404, "Order not found"],
  SUBSCRIPTION_ACTIVE: [409, "You already have an active subscription"],
  NO_ACTIVE_SUBSCRIPTION: [404, "No active subscription"],
  INVOICE_NOT_READY: [409, "The invoice is not ready yet"],
  BILLING_DETAILS_REQUIRED: [422, "Billing state is required"],

  // Google sign-in and social connect
  GOOGLE_LOGIN_DISABLED: [403, "Google sign-in is currently disabled"],
  GOOGLE_TOKEN_INVALID: [
    401,
    "Google sign-in could not be confirmed. Please try again",
  ],
  GOOGLE_EMAIL_CONFLICT: [
    409,
    "An account with this email exists but the email is not verified. Sign in with your password first",
  ],
  SOCIAL_ACCOUNT_TAKEN: [
    409,
    "This account is already connected to another profile",
  ],
  SOCIAL_CONNECT_FAILED: [400, "The account could not be connected"],

  // Support
  SUPPORT_LIMIT_REACHED: [
    409,
    "You already have 5 open conversations with support",
  ],
  APPEAL_NOT_AVAILABLE: [
    409,
    "You can appeal only while suspended, one appeal at a time",
  ],

  // Safety and admin
  REPORT_ALREADY_OPEN: [409, "You already reported this"],
  CANNOT_TARGET_SELF: [422, "You cannot do this to yourself"],
  CANNOT_MODIFY_SELF: [
    409,
    "You cannot change your own staff account this way",
  ],
  LAST_ADMIN: [409, "At least one active Admin must remain"],
  ROLE_IN_USE: [409, "This role is assigned to team members"],
} as const satisfies Record<string, readonly [number, string]>;

export type ErrorCode = keyof typeof ERROR_CODES;

/**
 * Unique/check constraint name → domain code (P2002 / 23505 / 23514 mapping).
 * Names come from the migrations; keep them in sync.
 */
export const CONSTRAINT_ERROR_CODES: Record<string, ErrorCode> = {
  Member_email_key: "DUPLICATE_KEY",
  Member_phone_e164_key: "DUPLICATE_KEY",
  applications_unique_apply: "ALREADY_APPLIED",
  negotiations_one_pending: "NEGOTIATION_PENDING",
  company_verifications_one_open: "VERIFICATION_ALREADY_OPEN",
  company_profiles_gstin_verified: "GSTIN_TAKEN",
  reports_one_open_per_reporter: "REPORT_ALREADY_OPEN",
  shortlists_company_id_name_key: "DUPLICATE_KEY",
  wallets_balance_non_negative: "INSUFFICIENT_CREDITS",
  subscriptions_one_active: "SUBSCRIPTION_ACTIVE",
  invitations_listing_id_talent_id_key: "ALREADY_INVITED",
  social_accounts_oauth_once: "SOCIAL_ACCOUNT_TAKEN",
  blocks_not_self: "CANNOT_TARGET_SELF",
};
