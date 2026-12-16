# Error codes

Every error response has the shape

```json
{ "success": false, "error": { "code": "LISTING_NOT_LIVE", "message": "...", "requestId": "...", "timestamp": "...", "details": {} } }
```

Clients switch on `code`. `message` is a localised default (`en`, `te`, `hi`) and may change;
`details` carries per-field messages for `VALIDATION_ERROR`. In production, `5xx` messages are
generic and the `requestId` is what support needs.

The catalogue lives in `nestjs-backend/src/core/errors/codes.ts` (domain code → HTTP status and
default message). Unique and check constraints map to codes through `CONSTRAINT_ERROR_CODES` in the
same file, so a race lost at the database (two applications at once, a second open report) returns
the same code as the application-level check. Serialization conflicts are retried; when retries run
out the client gets `503 DB_BUSY` and should retry.

Socket.io acks use the same codes: `{ ok: false, error: { code, message } }`.

Messages are written for members, not developers: each says what went wrong and what to do next.
Field messages in `details` come from a global Zod error map
(`nestjs-backend/src/core/errors/zod-messages.ts`), e.g. `{ "displayName": "Display name must be at
least 3 characters." }`; a message a schema sets itself wins. Framework text (Nest's "Cannot GET /x",
Fastify body-parser errors) is logged and replaced by the status fallback below; stack traces are
never returned outside `EXPOSE_STACK_TRACES=true` in development. Clients map codes and statuses to
their own copy in `lib/api/errors.ts` (web) and `my-expo-app/src/api/errors.ts` (mobile); see
`context/features/forms-and-errors.md`.

#### Status fallbacks (no domain code)

| HTTP | code | Default message |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | We couldn't process this request. Refresh the page and try again. |
| 400 | `INVALID_JSON` | We couldn't read this request. Refresh the page and try again. |
| 413 | `PAYLOAD_TOO_LARGE` | This is too large to send. Shorten the text or choose a smaller file. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | This file or request type isn't supported. |

## Authentication layer (kept from v1)

| HTTP | code | Meaning |
| --- | --- | --- |
| 401 | `INVALID_CREDENTIALS` | Unknown account or wrong password (same response for both) |
| 403 | `EMAIL_NOT_VERIFIED` | Correct password, email not verified yet |
| 409 | `EMAIL_TAKEN` | Sign-up with an existing email |
| 423 | `ACCOUNT_LOCKED` | Too many failed sign-ins: a progressive delay per account + IP, and a ceiling of 50 failures per account per hour across all IPs |
| 400 | `INVALID_TOKEN` | Verification or reset token unknown, used or expired |
| 401 | `REFRESH_MISSING` / `REFRESH_INVALID` / `REFRESH_EXPIRED` / `REFRESH_REUSED` | Refresh failures; the web cookie is cleared, a reuse revokes the family |
| 403 | `CSRF_ORIGIN_REQUIRED` / `CSRF_ORIGIN_BLOCKED` | A cookie-bearing mutation without an allowed `Origin`/`Referer` |

## Catalogue

| Code | HTTP | Meaning |
| --- | --- | --- |
| `GOOGLE_LOGIN_DISABLED` | 403 | Google sign-in is unavailable. |
| `GOOGLE_TOKEN_INVALID` | 401 | Invalid, expired, or consumed Google credential. The client should request a new credential. |
| `GOOGLE_EMAIL_CONFLICT` | 409 | A member with that email must verify it before linking Google. |
| `SOCIAL_ACCOUNT_TAKEN` | 409 | A different talent profile is connected to the external account. |
| `SOCIAL_CONNECT_FAILED` | 400 | The provider authorization could not be completed. |
| `COMPANY_OWNER_REQUIRED` | 403 | This action requires the company owner. |
| `COMPANY_SEAT_LOCKED` | 403 | The member's workspace access is unavailable. |
| `SEAT_LIMIT_REACHED` | 409 | Active memberships and pending invitations exhaust the plan's seats. |
| `ALREADY_REGISTERED` | 409 | The phone used to accept an invitation already belongs to an account. |
| `LINK_LIMIT_REACHED` | 409 | The profile links limit has been reached. |
| `HANDLE_INVALID` | 422 | The handle is not 3–30 lowercase letters, digits, `.` or `_` (starting and ending alphanumeric, no `..`/`__`). |
| `HANDLE_RESERVED` | 422 | The handle is a reserved word, a `deleted_` name, impersonates the platform or is offensive. |
| `HANDLE_TAKEN` | 409 | Another profile owns the handle, now or in the past (retired handles are never reissued). |
| `HANDLE_CHANGE_TOO_SOON` | 409 | The handle changed less than 30 days ago; `details.nextChangeAt` says when it can change. |
| `PROFILE_GONE` | 410 | The public profile belongs to a deleted account. |
| `ROLE_HAS_APPLICANTS` | 409 | An existing application prevents removal or a conflicting change to a listing role. |
| `UNLOCK_PRICE_CHANGED` | 409 | The unlock price differs from the confirmed quote. The response includes the current cost. |
| `ALREADY_INVITED` | 409 | The pair already has an invitation or a related workflow. |
| `INVITATION_NOT_FOUND` | 404 | The marketplace invitation is unavailable to the caller. |
| `INVITATION_CLOSED` | 409 | The marketplace invitation has already been answered, cancelled, or expired. |
| `PLAN_REQUIRED` | 403 | The workspace plan lacks the requested entitlement. |
| `SUPPORT_LIMIT_REACHED` | 409 | The member has reached the allowed number of open support conversations. |
| `APPEAL_NOT_AVAILABLE` | 409 | The account cannot currently open an appeal. |

### Platform

| HTTP | code | Default message |
| --- | --- | --- |
| 422 | `VALIDATION_ERROR` | Some details need fixing. Check the highlighted fields and try again. |
| 404 | `NOT_FOUND` | We couldn't find that. It may have been removed, or the link may be wrong. |
| 429 | `RATE_LIMITED` | You're going a bit fast. Wait a moment and try again. |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | An Idempotency-Key header (UUID) is required |
| 409 | `IDEMPOTENCY_MISMATCH` | This Idempotency-Key was used with a different request |
| 409 | `REQUEST_IN_PROGRESS` | An identical request is still being processed |
| 409 | `INVALID_TRANSITION` | This action is not allowed in the current state |
| 409 | `VERSION_CONFLICT` | Someone else changed this while you were editing. Reload to see the latest version, then try again. |
| 409 | `DUPLICATE_KEY` | This already exists. Check for an existing entry before adding a new one. |
| 503 | `DB_BUSY` | We're busy right now. Please try again in a few seconds. |
| 503 | `MAINTENANCE` | The service is under maintenance. Please try again later. |
| 403 | `FEATURE_DISABLED` | This feature isn't available right now. Please try again later. |
| 400 | `UNSUBSCRIBE_LINK_INVALID` | The email unsubscribe link is not valid |
| 401 | `WEBHOOK_SIGNATURE_INVALID` | Invalid webhook signature |
| 500 | `INTERNAL_ERROR` | Something went wrong on our side. Please try again in a moment. |

### Authentication and access

| HTTP | code | Default message |
| --- | --- | --- |
| 401 | `AUTH_REQUIRED` | Please sign in to continue. |
| 401 | `SESSION_INVALID` | Your session has ended. Please sign in again. |
| 403 | `FORBIDDEN` | You don't have permission to do this. Ask an admin if you think you should. |
| 404 | `SIGNUP_DISABLED` | Not found |
| 403 | `ACCOUNT_SUSPENDED` | Your account is suspended |
| 403 | `ACCOUNT_BLOCKED` | Your account has been blocked |
| 401 | `ACCOUNT_DELETED` | This account no longer exists |
| 403 | `ACCOUNT_TYPE_REQUIRED` | This action is not available for your account type |
| 409 | `ACCOUNT_TYPE_MISMATCH` | This phone number is registered with a different account type |
| 403 | `COMPANY_NOT_VERIFIED` | Your company must be verified first |
| 403 | `ONBOARDING_INCOMPLETE` | Complete your profile first |
| 422 | `CONSENT_REQUIRED` | You must accept the terms and privacy policy |
| 422 | `PHONE_INVALID` | Enter a valid Indian mobile number |
| 403 | `PHONE_LOGIN_DISABLED` | Phone sign-in is not available yet |
| 401 | `OTP_INVALID` | The code is incorrect or has expired |
| 429 | `OTP_TOO_MANY_ATTEMPTS` | Too many incorrect codes. Request a new code. |
| 422 | `NEW_MEMBER_ACCOUNT_TYPE_REQUIRED` | Choose talent or company to create your account |
| 403 | `MFA_REQUIRED` | Set up two-factor authentication to continue |
| 401 | `MFA_TOKEN_INVALID` | The sign-in step expired. Sign in again. |
| 401 | `MFA_CODE_INVALID` | The authentication code is incorrect (clients must not refresh and resend on it) |
| 409 | `MFA_ALREADY_ENABLED` | Two-factor authentication is already enabled |
| 409 | `MFA_NOT_SETUP` | Start two-factor setup first |
| 403 | `REAUTH_REQUIRED` | Confirm it is you to continue |
| 423 | `MFA_LOCKED` | Too many incorrect codes. Try again later (`details.retryAfterSeconds`) |
| 409 | `MFA_METHOD_MISMATCH` | This account uses a different verification method |
| 409 | `MFA_METHOD_NOT_ALLOWED` | Your account must use an authenticator app |
| 409 | `MFA_REQUIRED_BY_POLICY` | Two-factor authentication is mandatory for your account |
| 409 | `MFA_SETUP_EXPIRED` | Setup expired. Start again |
| 409 | `EMAIL_REQUIRED` | Add and verify an email first |
| 403 | `RESET_SECOND_FACTOR_REQUIRED` | Enter your authenticator or recovery code |
| 400 | `INVITE_INVALID` | This invitation is invalid or has expired |
| 403 | `NOT_STAFF_ACCOUNT` | This account is not a staff account |
| 403 | `STAFF_SIGN_IN_REQUIRED` | Staff accounts sign in on the admin panel |
| 401 | `STAFF_IDLE_TIMEOUT` | Signed out after inactivity |

### Media

| HTTP | code | Default message |
| --- | --- | --- |
| 404 | `MEDIA_NOT_FOUND` | Media not found |
| 403 | `MEDIA_KIND_NOT_ALLOWED` | You cannot upload this kind of media |
| 422 | `MEDIA_MIME_NOT_ALLOWED` | This file type is not allowed |
| 422 | `MEDIA_TOO_LARGE` | The file is too large |
| 409 | `MEDIA_NOT_READY` | The media is not ready yet |
| 409 | `MEDIA_UPLOAD_INCOMPLETE` | The upload is not complete |
| 409 | `MEDIA_INVALID_STATE` | The upload cannot be changed in its current state |

### Profiles

| HTTP | code | Default message |
| --- | --- | --- |
| 404 | `PROFILE_NOT_FOUND` | Profile not found |
| 404 | `TALENT_NOT_FOUND` | Talent not found |
| 422 | `GUARDIAN_DETAILS_REQUIRED` | Guardian details are required for members under 18 |
| 422 | `SLOT_INVALID` | This media slot or position is not allowed |
| 409 | `WORK_EMAIL_NOT_SET` | Add a work email first |
| 401 | `WORK_EMAIL_CODE_INVALID` | The verification code is incorrect or has expired |

### Verification, KYC, guardian

| HTTP | code | Default message |
| --- | --- | --- |
| 422 | `GSTIN_INVALID` | The GSTIN is not valid |
| 409 | `GSTIN_TAKEN` | This GSTIN is already verified for another company |
| 422 | `ID_NUMBER_INVALID` | The ID number is not valid |
| 409 | `VERIFICATION_ALREADY_OPEN` | A verification request is already under review |
| 409 | `ALREADY_VERIFIED` | Already verified |
| 422 | `REASON_REQUIRED` | A reason is required |
| 409 | `KYC_SUBMISSION_REQUIRED` | Required KYC submissions are missing |
| 409 | `KYC_ALREADY_PENDING` | A KYC submission is already pending review |
| 403 | `GUARDIAN_CONSENT_REQUIRED` | Guardian consent must be approved first |
| 409 | `NOT_A_MINOR` | This profile does not belong to a minor |
| 409 | `STILL_A_MINOR` | The talent is still under 18 |

### Listings

| HTTP | code | Default message |
| --- | --- | --- |
| 404 | `LISTING_NOT_FOUND` | Listing not found |
| 422 | `LISTING_INCOMPLETE` | The listing is missing required details |
| 409 | `LISTING_NOT_EDITABLE` | This listing can no longer be edited |
| 409 | `LISTING_NOT_LIVE` | This listing is not live |
| 409 | `APPLICATIONS_CLOSED` | This listing no longer accepts applications |

### Applications and negotiation

| HTTP | code | Default message |
| --- | --- | --- |
| 404 | `APPLICATION_NOT_FOUND` | Application not found |
| 409 | `ALREADY_APPLIED` | You have already applied |
| 422 | `ROLE_REQUIRED` | Choose a role to apply for |
| 403 | `ROLE_NOT_ELIGIBLE` | You are not eligible for this role |
| 422 | `DISCLOSURE_REQUIRED` | You must accept the required disclosures |
| 422 | `AUDITION_REQUIRED` | This role requires an audition video |
| 403 | `KYC_NOT_APPROVED` | Your ID verification must be approved before you can apply |
| 409 | `KYC_REQUIRED` | The talent must complete KYC before being selected for paid work |
| 404 | `NEGOTIATION_NOT_FOUND` | Negotiation not found |
| 409 | `NEGOTIATION_PENDING` | A negotiation is already pending |

### Chat and credits

| HTTP | code | Default message |
| --- | --- | --- |
| 402 | `INSUFFICIENT_CREDITS` | Not enough credits |
| 404 | `THREAD_NOT_FOUND` | Conversation not found |
| 403 | `CHAT_NOT_STARTED` | The company must send the first message |
| 409 | `THREAD_CLOSED` | This conversation is closed |
| 409 | `E2EE_REQUIRED` | The conversation is end-to-end encrypted; send ciphertext (update the app) |
| 409 | `E2EE_NOT_ENABLED` | Ciphertext sent to a conversation that is not encrypted |
| 409 | `E2EE_EPOCH_CONFLICT` | The group keys moved on (`details.epoch`): sync the E2EE inbox, then retry |
| 404 | `E2EE_DEVICE_UNKNOWN` | The E2EE device is not registered to this member or was revoked |
| 409 | `E2EE_NOT_READY` | Encryption cannot start: contacts not revealed or a participant has no device |
| 403 | `MEMBER_BLOCKED` | You cannot interact with this member |
| 422 | `POST_LINK_NOT_ALLOWED` | Only Instagram, YouTube and Facebook links are allowed |
| 409 | `NOT_SELECTED` | Available after the talent is selected |
| 404 | `AGREED_TERMS_NOT_FOUND` | Agreed terms not found |

### Billing

| HTTP | code | Default message |
| --- | --- | --- |
| 403 | `PURCHASES_DISABLED` | Purchases are not available yet |
| 404 | `ITEM_NOT_FOUND` | Item not found |
| 404 | `ORDER_NOT_FOUND` | Order not found |
| 409 | `SUBSCRIPTION_ACTIVE` | You already have an active subscription |
| 404 | `NO_ACTIVE_SUBSCRIPTION` | No active subscription |
| 409 | `INVOICE_NOT_READY` | The invoice is not ready yet |
| 422 | `BILLING_DETAILS_REQUIRED` | Billing state is required |

### Safety and admin

| HTTP | code | Default message |
| --- | --- | --- |
| 409 | `REPORT_ALREADY_OPEN` | You already reported this |
| 422 | `CANNOT_TARGET_SELF` | You cannot do this to yourself |
| 409 | `CANNOT_MODIFY_SELF` | You cannot change your own staff account this way |
| 409 | `LAST_ADMIN` | At least one active Admin must remain |
| 409 | `ROLE_IN_USE` | This role is assigned to team members |

## Socket handshake codes

`connect_error` on `/chat` carries one of these in `err.message` and `err.data.code`:
`AUTH_REQUIRED`, `SESSION_INVALID`, `ACCOUNT_BLOCKED`, `TOO_MANY_CONNECTIONS` (see
[`REALTIME.md`](REALTIME.md)).

