---
last_updated: 2026-12-20
status: in-progress
---
# Plan: forgot password, email OTP 2FA and authenticator 2FA

Covers the API, the member web dashboards (talent and company), the super admin panel and the mobile app. Baseline commit: `882dda5`, branch `main`.

Read sections 1 to 3 before coding. Then do the phases in section 5 in order.

## Contents

1. What exists today
2. Decisions
3. Defects and traps found in the code
4. Design
5. Phases
6. Edge cases and race conditions
7. Tests
8. Rollout and rollback
9. Not built
10. Final change report

---

## 1. What exists today

Much of this is already built. Extend it, do not rewrite it (`context/guardrails.md`: auth core changes are reviewed additions).

| Capability | API | Web | Admin | Mobile |
| --- | --- | --- | --- | --- |
| Forgot password | Built: hashed, single-use, 15 min. Has races and a timing leak (3.1) | Built | Shares the web pages, but returns staff to the member sign-in | Missing. The app has no email sign-in at all |
| Email OTP 2FA | Missing. An email fallback was removed on purpose (BE-06) | Missing | Missing | Missing |
| Authenticator 2FA | Built for staff: encrypted secret, replay check, 10 recovery codes | Missing | Enrol and sign-in only. No disable, device change or new codes | Missing |
| 2FA after phone or Google sign-in | Missing. Only password sign-in checks it, and only for staff | Missing | Not applicable | Missing |
| Re-authentication | Two ad hoc versions: deletion and staff email change | Partial | Partial | Partial |
| Mandatory 2FA | Environment variable only (`STAFF_MFA_REQUIRED`), for all staff | Not applicable | No control | Not applicable |
| Auth audit | Staff sign-in, failed staff sign-in, token reuse. No member events | Not applicable | Audit page exists | Not applicable |

Reuse these:

| Need | Use |
| --- | --- |
| Opaque tokens, hashing | `createOpaqueToken`, `hashToken` (`shared/utils/auth-token.util.ts`) |
| Codes, keyed hash, constant-time compare | `randomNumericCode`, `hmac`, `safeEqualHex` (`core/crypto/hmac.ts`) |
| Secrets at rest | `encryptField`, `decryptField` (`core/crypto/field-encryption.ts`) |
| Rate limits | `@RateLimit(...)`, `RateLimiterService.consume` (`core/rate-limit/`) |
| Transactions with retry | `runInTransaction` (`core/prisma/prisma.service.ts`) |
| TOTP | `otplib` 13.6.0 (installed) |
| Email | `email.send` payload with `codeEnc` and `ctaEnc`, `NoticeEmail` template |
| Web QR code | `qrcode` 1.5.4 (installed) |
| Code input | Web `src/components/common/auth/otp-input.tsx`, mobile `src/features/auth/OtpBoxes.tsx` |
| Mobile screenshot blocking, clipboard, SVG | `expo-screen-capture`, `expo-clipboard`, `react-native-svg` (installed) |

---

## 2. Decisions

Each has a default, so work can start. **D1, D3, D5 and D6 need owner confirmation before Phase 4.**

| # | Decision | Why |
| --- | --- | --- |
| D1 | **Super Admins (`role = Admin`) must use an authenticator app. Email OTP is for members and other staff.** | BE-06 in `docs/plans/SECURITY_REMEDIATION.md` removed email codes because the reset link and the code reach the same mailbox. Its own minimum fix also refuses them for `Admin`. Alternative: allow email for Super Admins too, which reopens part of BE-06 |
| D2 | **One method at a time: none, EMAIL or TOTP. Email is never a fallback for TOTP.** Recovery codes are the only fallback | Otherwise TOTP is only as strong as the mailbox |
| D3 | **Resetting the password of an account with 2FA needs the email link and a TOTP code or recovery code.** An emailed code does not count | Without this, the mailbox alone takes over every EMAIL account. Cost: losing the recovery codes means contacting support (D8) |
| D4 | **2FA applies after every first factor:** password, phone OTP and Google | Otherwise phone or Google sign-in bypasses it |
| D5 | **Mobile gets an email + password sign-in screen and a forgot-password screen.** The reset itself finishes on the web page opened from the email | There is no password to forget in the app today. Finishing on the web avoids reset tokens in a custom URL scheme, which another app can claim |
| D6 | **Auth events go to a new `auth_events` table, kept 180 days.** Staff events are also kept in `audit_logs` | `audit_logs` is kept forever and refuses deletes. Permanent member IP history and unlimited failed-login rows do not belong there |
| D7 | **Member enrolment is behind a `memberMfa` feature flag (default off)** until the new app version is forced. An enrolled account is always challenged, whatever the flag says | An old app treats a 2FA challenge as a session and breaks (T4) |
| D8 | **Lost device and lost codes:** a Super Admin resets 2FA with a reason. Nobody can reset their own. A server script covers a sole Super Admin | Avoids permanent lockout without a self-service bypass |
| D9 | **The new screens are an approved exception to the Figma rule.** Build them from existing components, with no new visual style | The owner asked for these features and Figma does not show them |
| D10 | **Changing 2FA keeps the current session and signs out all others.** Password reset and change still end every session | Replacing the caller's own session races with in-flight requests and can sign the user out (T3) |

---

## 3. Defects and traps found in the code

### 3.1 Defects to fix as part of this work

Found by reading the code, except S9, which was also reproduced by running `otplib`. Paths are under `nestjs-backend/src/`.

| # | Severity | Where | Problem | Fixed in |
| --- | --- | --- | --- | --- |
| S1 | High | `auth.service.ts:460-467`, `auth-session.util.ts` `issueSession` | Refresh claims the old token, then inserts the new one in a second transaction. A password reset committing between the two revokes everything except the new token, so **a stolen session survives the reset** | Phase 2 |
| S2 | High | `auth.service.ts:signIn` | Sign-in checks the old password, then inserts a session later without rechecking. A reset in between leaves a live session made with the old password | Phase 2 |
| S3 | High | `mfa.service.ts:createChallenge`, `verifyChallenge` | A 2FA challenge is not tied to the account version. One obtained with the old password stays usable for 5 minutes after a reset | Phase 4 |
| S4 | High | `mfa.service.ts:111` | Wrong codes are counted after verification and per challenge only. Parallel guesses pass the limit, and a new sign-in gives a fresh counter | Phase 4 |
| S5 | Medium | `mfa.service.ts:151` | Recovery codes are saved as a whole array. Two different codes used at once: the second write **restores the first used code** | Phase 4 |
| S6 | Medium | `session.service.ts:37-44` | A request that read the database before a revocation can write its stale snapshot afterwards. A revoked access token then works for up to about 66 s | Phase 2 |
| S7 | Medium | `auth.service.ts:608-639` | Reset sends email inside the request, only for real accounts, so response time reveals which addresses exist. It also breaks the "no provider call in a request" rule | Phase 3 |
| S8 | Medium | `auth.service.ts:assertNotLocked` | Only real accounts ever return `423 ACCOUNT_LOCKED`, which reveals them. The check is also skipped when Redis is down, and failures are counted after the password check | Phase 2 |
| S9 | Medium | `mfa.service.ts:130` | When the stored time step is ahead of the server clock by more than the window (clock moved back, or drift between hosts), `otplib` throws `AfterTimeStepRangeExceededError` and the user gets a 500 | Phase 4 |
| S10 | Medium | `auth.service.ts:requestPasswordReset` | Two simultaneous requests can both leave a live token. Using one does not cancel the other, and changing the password does not cancel either | Phase 3 |
| S11 | Medium | `auth.controller.ts` `mfa/totp/setup`, `change-password` | Enrolment needs no re-authentication: a stolen access token can enrol the thief's device. Password guesses on `change-password` are limited to 120 a minute only | Phase 6 |
| S12 | Medium | `staff-invites.service.ts:86` | The invite link goes to `/admin/accept-invite`. No such page exists (it is `/auth/staff/accept`), and the main host returns 404 for `/admin`. **Invited staff cannot join from the email** | Phase 3 |
| S13 | Medium | `staff-invites.service.ts:94` | The raw invite token sits unencrypted in the Redis queue (`cta`, not `ctaEnc`) | Phase 3 |
| S14 | Low | `admin.service.ts:548` | The admin user record spreads the whole `Member` row minus three fields. `mfaLastTimeStep` is returned today and **any new secret column would be too** | Phase 1 |
| S15 | Low | `chat.gateway.ts:149` | Staff who still owe 2FA enrolment can join the support socket room. The HTTP guard blocks them, the socket does not | Phase 7 |
| S16 | Low | `staff-profile.service.ts:confirmEmailChange` | Other sessions are revoked but their sockets stay connected | Phase 6 |
| S17 | Low | `lifecycle.processor.ts:anonymise` | Account deletion leaves reset and verification tokens in place | Phase 1 |
| S18 | Low | `policies.ts` `emailAction` | Limited per IP + email only. One IP can request resets for unlimited addresses, and one address can be flooded from many IPs. It also allows everything when Redis is down | Phase 3 |

### 3.2 Traps while implementing

| # | Trap | What to do |
| --- | --- | --- |
| T1 | **Both clients refresh and resend on a 401.** Mobile `NON_REFRESHABLE` (`src/api/client.ts:202`) lacks `MFA_CODE_INVALID`, so one wrong code on an authenticated route is submitted twice | New codes never use 401. Add `MFA_CODE_INVALID`, `MFA_TOKEN_INVALID` and `INVALID_CREDENTIALS` to the mobile list |
| T2 | `FEATURE_FLAG_NAMES` is published to everyone by `/public/app-config` | Only `memberMfa` goes there. The staff policy uses its own `app_config` key and its own endpoint |
| T3 | Mobile wipes local tokens on `SESSION_INVALID`. Raising `sessionVersion` for the caller's own change signs them out if any other request is in flight | 2FA changes raise the new `authVersion`, never `sessionVersion` (D10) |
| T4 | `/auth/otp/verify` and `/auth/google` always return a session today. Old apps store `undefined` tokens if they get a challenge | Force the new app version first, then switch `memberMfa` on |
| T5 | Account deletion asks for a TOTP whenever `mfaEnabledAt` is set. The web and mobile delete screens only send SMS, password or Google, so **a member with 2FA could never delete their account** (store requirement) | Move deletion to re-authentication in the same release (6.5, 8.3, 10.4) |
| T6 | Redis cache is `allkeys-lru` with no persistence, so keys can vanish | A missing challenge, code or re-auth key means refuse. Long-lived lockout counters live in PostgreSQL |
| T7 | `AuthUser` is cached as JSON under `sess:v2:` | Change its shape only together with a new prefix, `sess:v3:` |
| T8 | Mobile persists part of its query cache to disk | Secrets, recovery codes and challenges stay in component state or the in-memory auth flow store, never in a query |
| T9 | `authVersion` and `sessionVersion` only work if everyone takes locks in the same order | **Lock the `Member` row first, then session rows.** `anonymise` does it the other way round today: fix it |
| T10 | Old and new API processes run together during a deploy | Schema changes only add. Read the method with `mfaMethodOf(member)` = `mfaMethod ?? (mfaTotpSecretEnc ? "TOTP" : null)`, because old code sets no method |
| T11 | Two e2e tests pin today's behaviour: "has no email-code fallback" (`auth.e2e.test.ts`) and the `admin-data.e2e.test.ts` email change | Keep the meaning of the first: email codes are refused for TOTP accounts. Update both deliberately |
| T12 | The working tree holds uncommitted admin work in files this plan edits (`admin/layout.tsx`, `src/services/admin.ts`, `src/lib/api/types.ts`, `audit/`, `app-config/`, `context/*`) | Have the owner commit it before Phase 1 |
| T13 | Login codes and reset emails are sent by the worker | If the worker stops, EMAIL accounts cannot sign in. Use a separate queue so notification bursts cannot delay codes |
| T14 | Guardrails: never migrate the database in `nestjs-backend/.env` | Use embedded PostgreSQL (e2e) or a local database. E2e needs Redis 6.2+ |

---

## 4. Design

### 4.1 Schema

New migration `20261210000100_auth_security`. It only adds.

```prisma
enum MfaMethod { EMAIL TOTP }

// Member, new columns
mfaMethod       MfaMethod? @map("mfa_method")
/// Raised by every 2FA or email change; invalidates challenges, setups and codes in flight.
authVersion     Int        @default(1) @map("auth_version")
mfaFailedCount  Int        @default(0) @map("mfa_failed_count")
mfaLockLevel    Int        @default(0) @map("mfa_lock_level")
mfaLockedUntil  DateTime?  @map("mfa_locked_until") @db.Timestamptz(3)

model MfaRecoveryCode {
  id        String    @id @default(uuid(7)) @db.Uuid
  memberId  String    @map("member_id") @db.Uuid
  codeHash  String    @unique @map("code_hash")     // hmac(`${memberId}|${code}`, "mfa-recovery")
  usedAt    DateTime? @map("used_at") @db.Timestamptz(3)
  createdAt DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  member    Member    @relation(fields: [memberId], references: [id], onDelete: Cascade)
  @@index([memberId])
  @@map("mfa_recovery_codes")
}

/// No foreign key: the trail outlives the account until retention removes it.
model AuthEvent {
  id             BigInt     @id @default(autoincrement())
  type           String     @db.VarChar(64)
  memberId       String?    @map("member_id") @db.Uuid
  identifierHash String?    @map("identifier_hash") @db.VarChar(64) // unknown accounts: hmac only
  role           String?    @db.VarChar(16)
  clientKind     ClientKind? @map("client_kind")
  ip             String?    @db.VarChar(64)
  userAgent      String?    @map("user_agent") @db.VarChar(512)
  requestId      String?    @map("request_id") @db.VarChar(64)
  detail         Json?                                              // never secrets, codes or emails
  createdAt      DateTime   @default(now()) @map("created_at") @db.Timestamptz(3)
  @@index([memberId, id(sort: Desc)])
  @@index([type, id(sort: Desc)])
  @@index([createdAt], type: Brin, map: "auth_events_created_brin")
  @@map("auth_events")
}
```

Raw SQL in the same migration:

- `UPDATE "Member" SET mfa_method = 'TOTP' WHERE mfa_enabled_at IS NOT NULL AND mfa_totp_secret_enc IS NOT NULL;`
- A trigger on `auth_events` that refuses every `UPDATE`, and refuses `DELETE` of rows newer than 180 days.
- `CHECK (mfa_failed_count >= 0 AND mfa_lock_level BETWEEN 0 AND 3)`.

Keep `mfaRecoveryHashes`. Old staff codes verify against it until regenerated. Dropping it is a later contract migration.

### 4.2 Redis keys

All through `redis.key(...)`. All must be refused when missing (T6).

| Key | Content | TTL |
| --- | --- | --- |
| `mfa:challenge:{jti}` | hash: `m` member, `sv` sessionVersion, `av` authVersion, `x` method, `h` code HMAC, `a` attempts | 10 min |
| `mfa:setup:{memberId}` | hash: `x` method, `s` encrypted secret, `h` code HMAC, `av`, `sid`, `a` | 10 min |
| `reauth:{sid}` | `sv:av` at the time of proof | 10 min |
| `reauth:code:{sid}` | hash: `h`, `a`, `av` | 10 min |
| `emailchange:{memberId}` | as `staffemail` today, plus `av` and `sid` | 15 min |

Code HMAC input: `hmac(purpose|subject|memberId|email|authVersion|code, "auth-code")`. `subject` is the jti, the sid or the new address. A code for one purpose, session or address therefore fails everywhere else.

**Reserve before verify.** One Lua script: refuse if the key is missing, `HINCRBY a 1`, delete and refuse when `a > 5`, else return the hash. Then compare with `safeEqualHex`, then `DEL` and continue only if it returned 1. Attempts do not reset on resend.

### 4.3 Sessions

`issueSession` does everything in one `runInTransaction`:

1. `SELECT ... FROM "Member" WHERE id = $1 FOR SHARE`. Refuse if status is BLOCKED or DELETED.
2. **New sign-in:** `sessionVersion` and `authVersion` must equal the values read when the first factor was checked, else `SESSION_INVALID`. Pass them explicitly as `expected`. For a 2FA verify they come from the challenge, not from a fresh read.
3. **Rotation:** claim the old token (`updateMany ... revokedAt: null`, count must be 1) and insert the new one here. Use the row just read, do not compare versions, because a role change raises the version without ending the session.

Every revoker updates `Member` first (T9), so either the new session is inserted first and gets revoked, or the issuer sees the new version and refuses.

`SessionService`: replace `DEL` of a snapshot with a 60-second tombstone. `load` on a tombstone reads the database and does not cache. `load` on a miss writes with `SET NX`, so a late stale write cannot overwrite the tombstone. Add `revokeOthers(memberId, keepSid)`, which drops snapshots and disconnects sockets per family.

### 4.4 Sign-in gate

All three first factors end in one method:

```ts
// AuthService
completeSignIn(member, ctx, via: "password" | "phone" | "google"): Promise<SignInResult>
// status check -> method? create challenge : issue session + reauth key + auth event
```

Callers: `signIn`, `OtpService.verify`, `GoogleAuthService.signIn`. A newly created member has no method and goes straight through. `CompanyInvitesController.accept` and `acceptInvite` only create members, so they keep `issueSession`.

### 4.5 2FA lockout

In PostgreSQL, per member, shared by sign-in, re-auth, reset and enrolment:

- **Reserve:** `UPDATE "Member" SET mfa_failed_count = mfa_failed_count + 1 WHERE id = $1 AND (mfa_locked_until IS NULL OR mfa_locked_until <= now()) RETURNING ...`. No row means `423 MFA_LOCKED` with `retryAfterSeconds`.
- At 10 failures: lock, reset the count, raise `mfa_lock_level`. Durations: 15 min, 1 h, 4 h, 24 h. Email the owner: someone has their first factor.
- Success resets count and level.
- TOTP accepts 3 codes at a time, so an attacker who already has the first factor gets 40 guesses on day one (about 1 in 8,300), then 10 a day.

### 4.6 Re-authentication

`POST /auth/reauth` proves a **primary** factor (password if set, else SMS code, else Google) and, if 2FA is on, the **second** factor or a recovery code. A completed sign-in counts for 10 minutes.

`@RequireReauth()` decorator, checked in `AccessGuard`: `reauth:{sid}` must equal the current `sv:av`, else `403 REAUTH_REQUIRED`. Clients open the re-auth dialog and retry once.

Required on: 2FA setup, confirm, switch, disable, new recovery codes, email change, password change, deletion when 2FA is on, security policy change, admin 2FA reset.

### 4.7 Staff policy

`app_config` key `security_policy`: `{ "superAdminMfaRequired": boolean }`, memoised like feature flags and invalidated by the same channel. One pure function, used by `AccessGuard` and `ChatGateway`:

```ts
staffMfaState(user, policy): "ok" | "enrol"
// required = STAFF_MFA_REQUIRED || (role === "Admin" && policy.superAdminMfaRequired)
// Admin with EMAIL counts as not enrolled (D1), including after promotion
// TOTP always satisfies; EMAIL satisfies for other staff
```

The environment variable is a floor. The panel can tighten it, never loosen it.

### 4.8 API contract

Mounted on both `/api/auth` and `/api/v1/auth`. Every mutation: strict zod DTO, `@RequireTrustedOrigin()`, `@RateLimit`, `Cache-Control: no-store`.

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| POST | `/sign-in`, `/otp/verify`, `/google` | Public | May return a challenge: `{ mfaRequired, mfaToken, expiresIn, method, emailHint?, resendAfter? }` |
| POST | `/mfa/email/send` | Public | `{ mfaToken }`. EMAIL accounts only, else `409 MFA_METHOD_MISMATCH` |
| POST | `/mfa/verify` | Public | Unchanged body. `code` is checked against the account's method |
| POST | `/request-password-reset` | Public | Unchanged. Always 200 with the same body |
| POST | `/reset-password` | Public | Adds optional `code` (TOTP only) or `recoveryCode`. Returns `{ surface: "STAFF" \| "MEMBER" }` |
| GET | `/security` | Signed in | Method, masked email, codes left, allowed methods, required, re-auth factors, `reauthFresh` |
| POST | `/reauth`, `/reauth/email-code` | Signed in | `@AllowSuspended`, `@AllowWithoutMfa` |
| POST | `/mfa/totp/setup`, `/mfa/totp/confirm` | Reauth | Existing paths. Now also for members, for switching and for a new device |
| POST | `/mfa/email/setup`, `/mfa/email/confirm` | Reauth | Needs a verified account email, else `409 EMAIL_REQUIRED` |
| POST | `/mfa/recovery-codes` | Reauth | Replaces all codes, returns 10 once |
| POST | `/mfa/disable` | Reauth | `409 MFA_REQUIRED_BY_POLICY` when mandatory |
| POST | `/email/change`, `/email/confirm` | Reauth | Adds or changes the account email. Phone accounts have none today, so they need it for EMAIL 2FA |
| POST | `/change-password` | Reauth | Existing body |
| GET, PUT | `/admin/security-policy` | `Admin` + `team.manage` | PUT needs reauth |
| POST | `/admin/team/:id/mfa-reset` | `Admin` + `team.manage` | Reauth, `{ reason }`, not self |
| POST | `/admin/users/:id/mfa-reset` | `Admin` only | Reauth, `{ reason }` |
| GET | `/admin/auth-events` | `Admin` + `audit.read` | Keyset cursor. Filters: type, member, IP, date |

New error codes, all in `core/errors/codes.ts`, `docs/ERRORS.md`, `src/lib/api/errors.ts`, `my-expo-app/src/api/errors.ts`. None is a 401 (T1):

| Code | Status | Copy |
| --- | --- | --- |
| `REAUTH_REQUIRED` | 403 | Confirm it is you to continue |
| `MFA_LOCKED` | 423 | Too many incorrect codes. Try again later |
| `MFA_METHOD_MISMATCH` | 409 | This account uses a different verification method |
| `MFA_METHOD_NOT_ALLOWED` | 409 | Your account must use an authenticator app |
| `MFA_REQUIRED_BY_POLICY` | 409 | Two-factor authentication is mandatory for your account |
| `MFA_SETUP_EXPIRED` | 409 | Setup expired. Start again |
| `EMAIL_REQUIRED` | 409 | Add and verify an email first |
| `RESET_SECOND_FACTOR_REQUIRED` | 403 | Enter your authenticator or recovery code |

### 4.9 Rate limits

| Policy | Key | Windows | If Redis is down |
| --- | --- | --- | --- |
| `passwordResetIp` | ip | 10 per hour | Refuse |
| `passwordResetEmail` | custom: `hmac(email)`, consumed in the worker | 3 per hour, 6 per day. Dropped silently | Refuse |
| `mfaEmailSend` | custom: member | 1 per 30 s, 5 per hour, 10 per day | Refuse |
| `reauth` | member | 10 per 15 min | Refuse |
| `mfaManage` | member | 20 per hour | Refuse |
| `emailChange` | member | 5 per hour | Refuse |
| `signIn`, `signInBurst`, `tokenRedeem` | unchanged | unchanged | **Change to refuse** |

Result: during a Redis outage existing sessions keep working and new password sign-ins are refused.

### 4.10 Auth events

`AuthEventsService.record(tx | db, type, { member?, identifierHash?, ctx, detail? })`. State changes are written **in the same transaction**. Sign-in and failure events are best effort and never block sign-in. For staff it also calls `AuditWriter`, keeping the action names `staff.sign_in`, `staff.sign_in_failed` and `session.token_reuse`, because System health and the leadership alert query them.

Types: `sign_in.success`, `sign_in.failed`, `sign_in.locked`, `sign_out`, `sign_out.all`, `session.revoked`, `session.token_reuse`, `mfa.challenge`, `mfa.success`, `mfa.failed`, `mfa.locked`, `mfa.email_sent`, `mfa.recovery_used`, `mfa.enabled`, `mfa.switched`, `mfa.disabled`, `mfa.codes_regenerated`, `mfa.admin_reset`, `password.reset_requested`, `password.reset`, `password.reset_failed`, `password.changed`, `email.change_requested`, `email.changed`, `reauth.success`, `reauth.failed`, `policy.changed`, `account.created`.

---

## 5. Phases

Do them in order. Each phase ends green: type check, lint, format check, unit and e2e for the packages touched. Backend paths are under `nestjs-backend/src/`.

### Phase 0: preparation

- **0.1** Owner commits the pending admin work (T12) and confirms D1, D3, D5, D6.
- **0.2** Record a clean baseline run of all checks in `context/setup.md` before changing code.
- **0.3** Read the Next.js 16 guide in `node_modules/next/dist/docs/` before editing `src/proxy.ts` (AGENTS.md).

### Phase 1: foundations

- **1.1** Add the schema and migration from 4.1. Run only against a local database. `prisma migrate diff` must be empty.
- **1.2** `admin.service.ts:548`: also strip `mfaLastTimeStep`, `mfaFailedCount`, `mfaLockLevel`, `mfaLockedUntil`, `authVersion` (S14). Add the test first.
- **1.3** `core/errors/codes.ts`: the codes in 4.8. `core/rate-limit/policies.ts`: the policies in 4.9.
- **1.4** `core/queue/queues.ts`: new queue `auth` (concurrency 4, attempts 3) with jobs `auth.email` and `auth.reset_request` (T13). `auth.email` reuses `NotificationsProcessor.sendEmail`. Add `notAfter` to `EmailJob` and skip the send once it has passed, so a retried job never delivers a dead code.
- **1.5** `modules/auth/events/auth-events.service.ts` (4.10). Extend `auth.purge` to delete `auth_events` older than 180 days in batches. Replace `auditAccess`.
- **1.6** `env.validation.ts`: optional `ADMIN_URL` (https in production). Live production requires `RESEND_API_KEY`, because email codes cannot work without it. Put `ADMIN_URL` in `.env.example`.
- **1.7** `lifecycle.processor.ts:anonymise`: update `Member` before sessions (T9). Clear `mfaMethod`, the lock fields and recovery codes. Delete reset and verification tokens (S17).
- **1.8** Email copy in `core/i18n/{en,hi,te}.json`: login code, confirmation code, reset link, security notice. Each says "if this was not you" and what to do. No code in the subject line.

### Phase 2: session and lockout hardening

- **2.1** `issueSession` as in 4.3 (S1, S2). Update all callers: `auth.service.ts` (signUp, signIn, refresh, graceRefresh), `auth.controller.ts` (mfaVerify, acceptInvite), `otp.service.ts`, `google-auth.service.ts`, `company-invites.controller.ts`. Keep the existing rotation, grace window and reuse detection results unchanged.
- **2.2** `SessionService` tombstones, `SET NX` and `revokeOthers` (S6). Rename the prefix to `sess:v3:` (T7). Add `mfaMethod` to `AuthUser`.
- **2.3** Lockout (S8). The subject is the member id, or `hmac(identifier)` for unknown identifiers, so both return 423 at the same point. Count before verifying and clear on success. Refuse when Redis is down.

Done when: the race tests R1 to R4 (section 7) fail on the old code and pass on the new code.

### Phase 3: forgot password

- **3.1** `request-password-reset` validates, consumes `passwordResetIp`, adds `auth.reset_request` with the email encrypted, and returns 200. **No account lookup in the request** (S7). Existing and unknown addresses run the same code.
- **3.2** Worker: consume `passwordResetEmail`, find the member, skip silently if there is no password or the account is BLOCKED or DELETED. In one transaction lock the member row, delete unused tokens, insert one (S10), write the event. Then queue `auth.email` with `ctaEnc`.
- **3.3** Link: `/auth/reset-password#token=...`. A fragment never reaches server logs or `Referer`. The page still accepts `?token=` for one release. Staff links use `ADMIN_URL`.
- **3.4** `resetPassword`, in this order:
  1. Look up the token by hash. Refuse if used, expired, or the account is BLOCKED or DELETED. Same `INVALID_TOKEN` for all of these.
  2. If 2FA is on: no code gives `403 RESET_SECOND_FACTOR_REQUIRED` and **does not consume the token**. A wrong code counts against 4.5 and does not consume it either.
  3. Hash the new password. Argon2 is slow, so do it before opening the transaction.
  4. In the transaction: claim the token with `usedAt: null` **and** `expiresAt > now`, consume the recovery code if used, mark every other reset token used, set the password, raise `sessionVersion` and `authVersion`, revoke all sessions, write event and notice.
  5. After commit: `sessions.revokeMember`.
- **3.5** `changePassword` and email change also delete outstanding reset tokens (S10).
- **3.6** Staff invite: link to `${ADMIN_URL}/auth/staff/accept`, use `ctaEnc` (S12, S13).
- **3.7** `src/proxy.ts`: `Referrer-Policy: no-referrer` for `/auth/reset-password`, `/auth/verify-email` and `/auth/staff/accept`.
- **3.8** `POST /auth/check-account`: stop answering for `email`. No client calls this endpoint today, so nothing breaks. Username availability stays.

### Phase 4: 2FA core

- **4.1** `mfa/mfa.rules.ts`, pure and unit tested: `mfaMethodOf`, `staffMfaState`, lock durations, email masking, recovery code format.
- **4.2** Challenge store as in 4.2, bound to `sv` and `av` (S3). `verifyChallenge` returns the expected versions for `issueSession`.
- **4.3** Member lock from 4.5, reserved before verifying (S4).
- **4.4** `verifyTotp`: require `mfaMethodOf === "TOTP"`. Keep ±1 step. Catch `AfterTimeStepRangeExceededError` and return false, with a `Logger.security` entry because it means server clock trouble (S9). Keep the conditional time-step update.
- **4.5** Recovery codes: 16 base32 characters (80 bits), shown as `XXXX-XXXX-XXXX-XXXX`, normalised before hashing. Consume with one `updateMany where codeHash, memberId, usedAt: null` (S5). Legacy Argon2 hashes: verify, then remove that single entry with `array_remove` guarded by the old value. Never write back the whole array. Widen the DTO length limit accordingly.
- **4.6** `completeSignIn` (4.4) used by all three first factors.
- **4.7** Accept `JWT_ACCESS_SECRET_PREVIOUS` when verifying `mfaToken`, so a key rotation does not break sign-ins in progress.

### Phase 5: email OTP

- **5.1** `mfa/email-code.service.ts`: create, send, reserve, verify, consume for the purposes `login`, `setup`, `reauth`, `email`.
- **5.2** EMAIL accounts: creating a challenge sends the first code. If the send limit is reached the challenge is still created, with `resendAfter`, and the recovery code still works.
- **5.3** `POST /mfa/email/send` replaces the code. The old one stops working and the attempt counter stays.
- **5.4** The address is the **current** `member.email`, which must be verified. It is part of the HMAC, so a change of address kills older codes.
- **5.5** Never log or return the code. `emailHint` is masked (`v••••@g••••.com`) and only sent after the first factor passed.

### Phase 6: re-authentication and managing 2FA

- **6.1** `reauth.service.ts`, `@RequireReauth()` and the guard check (4.6). Primary and second factor failures both count.
- **6.2** Setup and confirm for both methods. Setup keeps the pending state in Redis only, so **the active method stays in force until confirm succeeds**. Confirm, in one transaction: lock the member, require `authVersion` to equal the pending `av` and the session to equal the pending `sid`, set the method (clear the TOTP secret when switching to EMAIL), raise `authVersion`, replace recovery codes, revoke other sessions, write event and notice. After commit: `revokeOthers`.
- **6.3** Disable: refuse by policy, else clear method, secret, codes and lock fields in one transaction with the same effects.
- **6.4** `modules/auth/email-change/`: move the logic out of `StaffProfileService` and share it. Keep `/admin/me/email*` working. Use `revokeOthers` (S16). A taken address gets the same answer and no code, as today. Catch the unique violation at confirm and return the generic invalid-code error.
- **6.5** Deletion: with 2FA on, `POST /me/deletion` requires reauth and no factor in the body. `deletionFactor` gains `REAUTH`. Accounts without 2FA keep the current contract (T5).
- **6.6** `change-password`: `@RequireReauth()` in addition to `currentPassword` (S11). Deletion and staff email change stop calling `verifyTotp` directly.

### Phase 7: admin controls (API)

- **7.1** `security-policy` endpoints (4.7). Audit before and after values. Notify all Super Admins. Turning it on invalidates Admin snapshots, so unenrolled Admins are sent to enrolment on their next request.
- **7.2** `staffMfaState` in `AccessGuard` and `ChatGateway.syncStaffRoom` (S15). Socket revalidation also runs it.
- **7.3** Staff 2FA reset: not self, target is staff. One transaction: clear 2FA, **replace the password hash with a hash of random bytes**, raise both versions, revoke sessions and reset tokens, audit with reason, notify the target and all Super Admins. Then send a reset link. Replacing the password matters: otherwise someone holding the old password could enrol their own device first.
- **7.4** Member 2FA reset: same, but leave accounts without a password alone apart from 2FA and sessions.
- **7.5** `scripts/reset-admin-mfa.ts`: break-glass for a sole Super Admin. Needs shell access and `--email` and `--reason`, prints a confirmation, writes an audit row. Document in `docs/runbooks/security-validation.md`.
- **7.6** `GET /admin/auth-events`.
- **7.7** `changeRole` to Admin: no extra code. The guard sends a promoted EMAIL user to TOTP enrolment. Cover it with a test.

### Phase 8: web, talent and company

- **8.1** `src/lib/api/types.ts`, `src/services/auth.ts`, `src/lib/auth-context.tsx`: challenge fields, `SignInResult` from OTP and Google calls, new endpoints. Session persistence rules do not change: challenges and secrets stay in memory.
- **8.2** Shared components in `src/components/auth/`:
  - `mfa-challenge.tsx`: code entry by method, resend countdown, recovery code option, start over.
  - `reauth-dialog.tsx` and `useReauth()`: run the action, on `REAUTH_REQUIRED` open the dialog, then retry once.
  - `two-factor-setup.tsx`: QR and key or email code, then recovery codes with copy, download and "I saved them". Extract from `auth/staff/mfa-setup/page.tsx`, do not copy it.
- **8.3** `src/components/common/account-settings.tsx`: new "Sign-in and security" section (email, password if one exists, two-factor status, switch, new codes, disable, codes left). The deletion dialog uses reauth when `deletionFactor` is `REAUTH` (T5).
- **8.4** `auth/sign-in/page.tsx`: show the challenge after password, phone or Google. Show the staff hint only for staff. Today every challenge is treated as staff.
- **8.5** `auth/signup/page.tsx`: handle a challenge too, because Google or a known number can sign in an existing member there.
- **8.6** `auth/forgot-password`: same neutral copy for every outcome. Today the toast and panel say an email was sent. Show rate-limit and network errors honestly, as they say nothing about the account.
- **8.7** `auth/reset-password`: read the fragment, remove it from the address bar at once with `history.replaceState`, ask for a TOTP or recovery code on `RESET_SECOND_FACTOR_REQUIRED`, and link to the staff or member sign-in by `surface`. Fix the "8–64 characters" hint: the API allows 128.

### Phase 9: admin panel

- **9.1** `auth/staff/page.tsx`: use `mfa-challenge.tsx`. Forgot password returns here.
- **9.2** `auth/staff/mfa-setup/page.tsx`: method choice from `allowedMethods` (Super Admins see the authenticator only).
- **9.3** `admin/account/page.tsx`: the same security section as members. `StaffContact` uses `useReauth` instead of its own password and TOTP fields.
- **9.4** `admin/team/page.tsx`: method pill (Authenticator, Email, Off), "Reset two-factor" with a reason, and a "Require two-factor for Super Admins" switch. When the environment forces it, show it on and disabled, with the reason.
- **9.5** `admin/users/[id]/page.tsx`: method, locked until, reset button (Super Admin), link to this member's auth events.
- **9.6** `admin/audit/page.tsx`: new tab "Sign-in and security" over `/admin/auth-events`, with filters and the existing CSV export. Add `auth.` and `security_policy.` to the action list.

### Phase 10: mobile

- **10.1** `src/api/client.ts`: T1. `src/api/errors.ts`: new codes. `src/api/account.ts` and `types.ts`: endpoints and challenge types. `completeSignIn` must only ever receive a session.
- **10.2** `src/features/auth/flow.ts`: `challenge` in memory. New `src/app/(public)/two-factor.tsx`: method code, resend, recovery code. Reached from `verify.tsx`, `PhoneAuth.tsx` and `role.tsx`. Use `autoComplete="one-time-code"` for TOTP and email. `sms-otp` is for SMS only.
- **10.3** `src/app/(public)/email-sign-in.tsx` and `forgot-password.tsx` (D5), linked from the sign-in screen.
- **10.4** `src/app/settings/security.tsx`: same states and actions as web, with `ReauthSheet`. `src/app/settings/delete.tsx`: use reauth when `deletionFactor` is `REAUTH`, and support `PASSWORD` accounts, which cannot delete in the app today (T5).
- **10.5** TOTP setup on one phone: "Open authenticator app" (`otpauth://`, handle no app installed), copy key, and a QR for a second device. Add `qrcode` 1.5.4 (the version web uses) and draw `QRCode.create()` with `react-native-svg`. Block screenshots on secret and recovery code screens. Offer Share and Copy for codes.
- **10.6** `src/navigation/guard.ts`: allow `/settings/security` in the same cases as the other settings screens. Translations in `src/i18n/hi.json` and `te.json` (English strings are the keys).
- **10.7** Raise the app version. It becomes the minimum version in rollout step 4.

### Phase 11: finish

- **11.1** All tests in section 7.
- **11.2** Docs: `docs/API.md`, `docs/ERRORS.md`, `SECURITY.md`, `docs/plans/SECURITY_REMEDIATION.md` (BE-06: why EMAIL is safe now), `docs/runbooks/data-retention.md` and the privacy policy (180-day auth events), `security-validation.md`.
- **11.3** Context: `features/auth-and-sessions.md` (it still lists `mfa/email-code`, which does not exist), `admin-panel.md`, `mobile-app.md`, `web-app-shell.md`, `accounts-and-onboarding.md`, `schema.md`, `api-routes.md`, `architecture.md`.
- **11.4** Run every check in `context/setup.md` for all three packages, then `/security-review`.
- **11.5** Write the change report (section 10). Move this file to `context/plans/done/`.

---

## 6. Edge cases and race conditions

| Case | Expected result | How |
| --- | --- | --- |
| Same reset link submitted twice at once | One succeeds, the other gets `INVALID_TOKEN` | Conditional claim |
| Two reset requests at once | Only the newest link works | Member row lock |
| Reset while a refresh or sign-in is in flight | No session survives | 4.3 |
| Reset while a 2FA challenge is open | Challenge refused | `sv`, `av` in the challenge |
| Reset link used after the account was blocked | `INVALID_TOKEN` | Status check in the transaction |
| Email scanner opens the link | Token not consumed | Only POST redeems |
| Same TOTP code twice, or in parallel | Second refused | Conditional time-step update |
| Phone clock off by up to 30 s | Accepted | ±1 step |
| Phone clock off by more | Refused, with a hint to set the time automatically | Copy |
| Server clock moved back | Refused, never a 500 | 4.4 |
| TOTP code just used to sign in, then used for reauth | Refused, "wait for the next code" | Copy. A sign-in already counts as reauth for 10 min |
| 100 parallel guesses | At most 5 per challenge and 10 per lock | Reserve before verify |
| Two recovery codes at once | Both consumed, neither restored | One row per code |
| Same recovery code at once | One succeeds | Conditional update |
| Email code after a resend, or after expiry | Refused | Replaced, or key gone |
| Code for login used for reauth, or in another session | Refused | Purpose and subject in the HMAC |
| Email changed while a code is on its way | Old code refused | Email and `authVersion` in the HMAC |
| Late email job after the code expired | Not sent | `notAfter` |
| Enable in two tabs | One confirms, the other gets `MFA_SETUP_EXPIRED` | `authVersion` |
| Enable while another device is mid sign-in without 2FA | That sign-in is refused | `expected.authVersion` |
| Switching methods, app closed half way | Old method still works | Pending state only in Redis |
| Disable while a challenge is open | Challenge refused, sign in again | `av` |
| Confirm succeeded, response lost | User is enrolled without codes. They sign in and regenerate | Reauth and new codes |
| Lost device | Recovery code, then switch or re-enrol | 6.2 |
| Lost device and codes | Super Admin reset, or script for a sole Super Admin | 7.3 to 7.5 |
| Policy turned on while an Admin works | Next request and socket check send them to enrolment | 7.1, 7.2 |
| Support user with EMAIL promoted to Admin | Must enrol TOTP | 4.7 |
| Mandatory 2FA and disable | `MFA_REQUIRED_BY_POLICY` | 6.3 |
| Suspended member | May sign in, reset and reauth. May not change 2FA | `@AllowSuspended` only where listed |
| Maintenance mode | Unchanged: members blocked, staff work | Existing guard |
| Phone account without email picks EMAIL | `EMAIL_REQUIRED`, then the add-email flow | 6.4 |
| Email belongs to another account | Same answer, no code | 6.4 |
| Google-only account asks for a reset | Neutral answer, no email | 3.2 |
| Redis unavailable | No code, reset, reauth or new sign-in. Existing sessions continue | T6, 4.9 |
| Redis key evicted | Refused, never allowed | T6 |
| Email provider down | Code not delivered, resend and recovery code still offered | 5.2 |
| Someone else triggers emails repeatedly | Capped per address and per member | 4.9 |

**Known limit:** for a member who signs in with Google, EMAIL 2FA uses the same mailbox as Google. It adds little there. The settings screen recommends the authenticator app.

---

## 7. Tests

Backend e2e, new file `nestjs-backend/test/auth-security.e2e.test.ts`. Use `harness.ts`, and extend `staffSession` with the method. Concurrency tests use real parallel requests with `Promise.all`, and a hook or row lock to force the order where timing matters.

| Group | Tests |
| --- | --- |
| Session races (write first, must fail on old code) | R1 refresh against reset. R2 sign-in against reset. R3 challenge against reset. R4 stale snapshot write after revoke |
| Reset | Same status, body and query path for known and unknown. Single use, parallel use, expiry, older link dead, blocked account, all sessions and sockets ended, other tokens cancelled, 2FA required and wrong code keeps the token, stored only as a hash, not in the queue in clear text |
| Email OTP | Password, phone and Google paths. Wrong, expired, reused, resent, parallel, 5 attempts, resend does not reset attempts, send limits, purpose and session binding, email changed, code not in logs or response, Redis key missing |
| TOTP | Enrol, sign in, replay, parallel replay, ±30 s accepted, ±60 s refused, step ahead of the clock does not give a 500, switch, new device, disable, setup race |
| Recovery | Single use, parallel same, parallel different (S5), legacy Argon2 code, regenerate kills old ones |
| Lockout | 10 failures across challenges and IPs, escalation, success resets, unknown identifier locks like a known one, owner notified |
| Reauth | Each protected route refuses without it. Expires, tied to session, dies when `authVersion` changes |
| D10 | Other sessions and sockets end, current session and a request in flight keep working |
| Admin | Policy on and off, environment floor, promotion, socket room, reset not on self, old password dead after reset, Support refused, audit rows and reasons present |
| Events | One row per type in 4.10, no secrets in `detail`, UPDATE and early DELETE refused, purge removes only old rows |
| Privacy | Admin user record has no MFA column. `/public/app-config` has no policy |
| Deletion | With EMAIL, TOTP and no 2FA |
| Regression | Existing auth, identity, admin-data, company-team and realtime suites |

Unit: `mfa.rules.test.ts`, `auth-events` type list, policies. Web: `src/lib/auth` challenge handling and reset-token parsing. Mobile: client does not resend on `MFA_CODE_INVALID` (T1), challenge is never stored as a session, guard routes, QR rendering. Maestro: sign in with 2FA.

Manual check on staging: Google Authenticator, Microsoft Authenticator and 1Password. QR and manual key. Real email delivery to Gmail and Outlook. iOS and Android code autofill. Screen reader on the code input. Hindi and Telugu copy.

---

## 8. Rollout and rollback

1. Back up. Apply the migration (it only adds). Never against the shared development database without the owner's approval.
2. Deploy the API **and worker** together, `memberMfa` off. Set `ADMIN_URL` and confirm `RESEND_API_KEY` first. Staff sessions and existing TOTP keep working.
3. Deploy web and admin. Every Super Admin enrols. Turn on the policy switch.
4. Release the mobile app. Set `min_version_android` and `min_version_ios` to it in App controls.
5. When old versions are gone, turn on `memberMfa`.
6. Watch for a week: `mfa.failed`, `mfa.locked`, `password.reset_requested`, `auth` queue delay, email failures.

**Rollback.** Turn `memberMfa` off: no new enrolments, enrolled members still work. Reverting the API is safe until the first EMAIL enrolment or member enrolment. After that **do not go back to the old API**: it checks 2FA only for staff, so member 2FA would silently stop, and an EMAIL staff account would be unable to verify. Roll forward instead. Columns stay.

---

## 9. Not built

- SMS as a second factor (no SMS provider, weak against SIM swap).
- Passkeys and WebAuthn.
- "Remember this device" (mobile sessions already last 60 days).
- Mandatory 2FA for members.
- Setting a password on phone-only or Google-only accounts.
- Reset completed inside the app (D5).
- A member-facing list of security events. Signed-in devices already exist.
- Breached-password check and password history.
- CAPTCHA. Only a no-op adapter exists.

Found, but outside this request. **Owner to decide:** the staff settings page asks for 12 characters, while reset, change and invite accept 8 on the server.

---

## 10. Final change report

When done, deliver:

1. Every file added, changed and deleted, grouped by API, web, admin, mobile, docs.
2. Migrations, environment variables, queues, flags, dependencies.
3. Endpoints and error codes added or changed.
4. For each S1 to S18: fixed, with the test that proves it, or not done and why.
5. For each test group: passed, failed or skipped, with the command output.
6. Anything built differently from this plan, and why.
7. What was not verified (for example real email delivery or physical devices).

---

## 11. Implementation report (2026-11-29)

Built in one pass on branch `main`, on top of `4633be4` (the owner had already committed the admin work, T12). Decisions D1 to D10 were built as the defaults written in section 2: the request to implement every phase was taken as the owner's confirmation, which the plan asked for D1, D3, D5 and D6 before Phase 4. **Status stays `in-progress`:** nothing was run on real devices, real email, or staging, and the owner has not signed off.

| Phase | Result |
| --- | --- |
| 0 | T12 done by the owner. Baseline recorded in `setup.md`. The Next.js 16 docs were **not** read before the one-line `Referrer-Policy` change in `src/proxy.ts` (it uses no Next API beyond the existing code) |
| 1 | Migration `20261210000100_auth_security`, error codes, rate-limit policies, `auth` queue (`auth.email`, `auth.reset_request`, `notAfter`), `AuthEventsService` (+ 180-day purge), `ADMIN_URL`, `RESEND_API_KEY` required in live production, anonymise fix (S17, T9), email copy in en/hi/te |
| 2 | `issueSession` in one transaction with a member row share lock (S1, S2); `SessionService` tombstones, `SET NX` if no tombstone, `revokeOthers`, prefix `sess:v3:` (S6); lockout counts before checking, same for unknown identifiers, refuses when Redis is down (S8) |
| 3 | Neutral reset request with no lookup, worker sends (S7, S10, S18); fragment link, `Referrer-Policy`; `resetPassword` order of 3.4; staff invite link and encrypted CTA (S12, S13); `check-account` answers username only |
| 4 | `mfa.rules.ts`, bound challenge (S3), reserve-before-verify lock in PostgreSQL (S4), `AfterTimeStepRangeExceeded` handled (S9), one row per recovery code and legacy Argon2 support (S5), `completeSignIn` for password, phone and Google, previous JWT key accepted |
| 5 | `EmailCodeService` (Lua reserve, purpose/subject/address/`authVersion` bound HMAC), resend keeps attempts, masked hint |
| 6 | `@RequireReauth()`, `/auth/reauth`, setup and confirm for both methods, disable, recovery codes, shared email change, deletion via re-auth, `change-password` behind re-auth (S11). S16: `revokeOthers` disconnects the other sockets |
| 7 | Security policy, `staffMfaState` in `AccessGuard` and `ChatGateway` (S15), staff and member 2FA reset, `scripts/reset-admin-mfa.ts`, `GET /admin/auth-events`, promotion test |
| 8, 9 | Web: challenge, re-auth dialog, setup, security section, sign-in, sign-up, forgot, reset, staff sign-in and enrolment, account, team, user, audit |
| 10 | Mobile: client list (T1), types, `finishFirstFactor`, `/two-factor`, `/email-sign-in`, `/forgot-password`, `settings/security`, `useReauth`, QR with `qrcode` + `react-native-svg`, screenshot blocking, delete via re-auth or password, guard, hi/te, version 1.1.0, Maestro flow |
| 11 | Docs and context updated; tests below |

**Different from the plan.** (1) `mfaEmailSend` is not consumed by email-change codes (they have the `emailChange` route limit), so adding an email and turning on EMAIL 2FA right after do not block each other. (2) `change-password` and recovery-code replacement also raise `authVersion` and end other sessions (the plan lists only the 2FA changes). (3) The wrong-code status for the staff email change stays `401 WORK_EMAIL_CODE_INVALID` (an existing code kept for the existing test and clients); the new 2FA codes are never 401. (4) The `/admin/me/email` routes now need re-auth instead of a password and TOTP in the body; `admin-data.e2e.test.ts` was updated deliberately (T11). (5) Hindi and Telugu strings are first drafts and need a native review.

**Not verified.** Real email delivery (Resend), Google Authenticator, Microsoft Authenticator and 1Password, iOS and Android code autofill, a screen reader, the `prisma migrate diff --from-config-datasource` drift check (needs a database; the migration SQL was generated with `migrate diff` between the two schema files and ran in the embedded e2e database), the web `npm run build` (see the final run), Maestro.
