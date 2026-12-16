# Security audit and remediation plan

| | |
| --- | --- |
| Audited revision | `170a790` (`main`), plus uncommitted landing-page changes in the working tree |
| Date | 2026-11-28 |
| Method | Read the source for every trust boundary. Bounded local checks only: zod URL parsing, WHATWG URL normalisation, Next.js param decoding. Nothing was sent to deployed hosts. |
| Out of scope | The hardcoded test OTP (`OTP_TEST_CODE` / `NEXT_PUBLIC_DEV_OTP_CODE`), which is a known placeholder. The rest of the OTP flow (attempt counters, rate limits, code consumption) was reviewed. |

## Implementation status (2026-11-28)

Phases 1 to 3 and the code parts of Phases 4 and 5 are implemented, each with tests. Deployment
steps and the checks that need live infrastructure are in
[`../runbooks/security-validation.md`](../runbooks/security-validation.md).

| ID | Status | Where it differs from the text below |
| --- | --- | --- |
| BE-01 | Done | `assertSections` also refuses the `team` section for new or edited roles, and a migration removes it from existing custom roles. Test: `nestjs-backend/test/admin-team.e2e.test.ts`. |
| BE-02 | Done | `viewDocument` is limited to `KYC_DOC`, `SELFIE`, `VERIFICATION_DOC` and `AUDITION`. |
| BE-03 | Done | `lib/server/backend-proxy.test.ts`. |
| BE-04 | Done | The worker's `/metrics` on port 5010 checks the same bearer token (one shared helper). |
| BE-05 | Done | Re-mux, then upload from disk (`putFile`) so a 200 MB video is not buffered. The back-fill is the scheduled job `media.sanitize-legacy`. |
| BE-06 | Done (recommended fix), then extended | The staff email fallback was removed end to end. The auth-security plan (2026-11) adds email codes back **as a method of its own, never as a fallback**: an account uses exactly one method; an authenticator account cannot sign in with an emailed code (`409 MFA_METHOD_MISMATCH`); Super Admins cannot use email at all (`409 MFA_METHOD_NOT_ALLOWED`); resetting the password of an account with 2FA needs the link **and** an authenticator or recovery code, so the mailbox alone no longer takes over an account. Email codes are for members and other staff who chose them. |
| MOB-01 | Done | The device preferences in the old plaintext store are copied to the encrypted one before it is cleared. `chat` stays in `PERSISTED_ROOTS`: message bodies were already excluded, and the thread list is what makes the inbox open offline. |
| BE-07 | Done | Images, videos and documents are written to `<uploadKey>.clean.<ext>`; the upload key is deleted after the row points at the new key. |
| BE-08 | Done | The helper is `httpUrl` (it accepts `http` and `https`). A migration clears stored non-http values. `lib/safe-href.ts` has no caller yet because no screen renders these values as links. |
| BE-09 | Done | Members use the (account, IP) scheme with a 50-per-hour account ceiling. Captcha after 3 failures is not wired: `CAPTCHA_PROVIDER` only has `noop`. `LOCK_TIME_MINUTES` was removed. |
| BE-10 | Done | |
| BE-11 | Done | The socket cap reads the `presence:{memberId}` counter (10), because `fetchSockets()` cannot serialise `socket.data` across instances. |
| WEB-01 | Done | The admin host keeps the storage origins in `frame-src` instead of `'none'`, because the verification page previews PDFs in an iframe. |
| NV-01 to NV-06 | Runbook | Need production access; the repository side is done (NV-02 is enforced and tested in `proxy.ts`; `docker-compose.yml` is labelled local-only). |
| MOB-03 to MOB-05 | Done | R8 and resource shrinking were already on. Added the https-only guard for production, `SYSTEM_ALERT_WINDOW` in `blockedPermissions`, screen-capture protection on the business-proof upload (the talent documents were already covered by `KycForm`), and UUID-only deep-link ids. |
| MOB-02 | Plan only | Pinning needs the real SPKI hashes, a backup key and a device test; a wrong pin bricks installed apps. The rollout plan is in the runbook (section 4). |

## 0. How to read this document

**Stack, as checked in the code.** The API is NestJS 12 on Fastify 5, with Prisma 7 on PostgreSQL 16. It uses two Redis instances (cache and BullMQ), Socket.io with the Redis adapter, and Backblaze B2 through presigned S3 URLs. One Next.js 16 app serves all three web surfaces:

- the landing site, `app/(landing)`;
- the user dashboards, `app/(talent)/member` and `app/(company)/company`;
- the Super Admin panel, `app/(admin)/admin`, which `proxy.ts` serves on `admin.<domain>`.

The browser reaches the API through a same-origin BFF (`app/api/**`). The mobile app is Expo 58 / React Native (`my-expo-app/`) and calls the API directly with bearer tokens.

**Status labels**

- **Confirmed**: the source path from attacker input to result is traced end to end.
- **Needs validation**: the issue depends on deployment configuration that is not in the repository (proxy, Nginx, Redis, B2 bucket policy). These items have no severity. Each lists the exact fact to check.
- **Hardening**: defence in depth with no exploit demonstrated. These items have no severity.

**Severity scale**

- *Critical*: an unauthenticated attacker gets code execution, the whole database, or arbitrary account takeover.
- *High*: an explicit control is fully defeated with real consequences.
- *Medium*: a real boundary violation with limited reach or uncommon preconditions.
- *Low*: minor disclosure, or an effect that needs sustained effort for little gain.

### Executive summary

The security baseline is strong. **No Critical issue was found.** Section 7 lists the controls that already work; keep them in place.

The serious problems are in the **Super Admin panel's authorisation model**:

- A staff member who is given the "Admin Team" section can make themselves a full Super Admin (BE-01).
- Every staff account can read every KYC document, selfie and audition video without the `documents.view` permission and without an audit record (BE-02).

Each fix is a few lines.

| ID | Area | Issue | Severity | Status |
| --- | --- | --- | --- | --- |
| BE-01 | Backend + Super Admin | A staff role with the "Admin Team" section can mint Super Admins | **High** | Confirmed |
| BE-02 | Backend + Super Admin | Any staff account reads private KYC, selfie and minor media through `GET /media/:id`, with no permission check and no audit | **High** | Confirmed |
| BE-03 | Backend (BFF) | `..` path segments escape the BFF's `/api/v1` prefix and reach internal API routes | Medium | Confirmed in source; end-to-end check in §2 |
| BE-04 | Backend | `/metrics` has no authentication unless `METRICS_TOKEN` is set | Medium | Confirmed |
| BE-05 | Backend | Uploaded videos keep GPS and device metadata; reels and showreels are public | Medium | Confirmed |
| BE-06 | Backend + Super Admin | The staff MFA email-code fallback reduces MFA to "controls the mailbox" | Medium | Confirmed |
| MOB-01 | Mobile | Chat and profile cache stored unencrypted in MMKV and included in Android backups | Medium | Confirmed |
| BE-07 | Backend | Presigned PUT stays valid after processing, so content can be swapped after sanitising | Low | Confirmed |
| BE-08 | Backend + Dashboards | `z.url()` accepts `javascript:` and `data:` URLs (a stored-XSS sink that nothing renders yet) | Low | Confirmed |
| BE-09 | Backend | Per-account lockout allows targeted lockout of password sign-in | Low | Confirmed |
| BE-10 | Backend | `nestjs-backend/.dockerignore` does not exclude `.env.production` / `.env.*` | Low | Confirmed |
| BE-11 | Backend (WebSocket) | `thread.join` has no throttle and there is no per-member socket cap | Low | Confirmed |
| WEB-01 | Landing + Dashboards + Admin | CSP `frame-src https:` and `img-src https:` are broader than needed | Low | Confirmed |
| NV-01 to NV-06 | Infra | Proxy trust, admin-host isolation, Redis/Postgres access, Nginx, bucket policy, secrets | – | Needs validation |
| MOB-02 to MOB-05 | Mobile | Certificate pinning, R8/minify, HTTPS-only release guard, screen capture, deep-link IDs | – | Hardening |

---

## Phase 1: High (fix before the next production deploy)

### BE-01: A staff role with the "Admin Team" section can mint Super Admins

**Areas:** Backend, Super Admin panel · **Severity:** High · **Status:** Confirmed

**Location**

- `nestjs-backend/src/common/auth/permissions.ts:30`: `"team.manage": ADMIN` declares the permission Admin-only.
- `nestjs-backend/src/common/auth/permissions.ts:65`: `permissionsForSections()` grants a section's permissions without checking that declaration. The `team` section maps to `["team.manage"]`.
- `nestjs-backend/src/modules/admin/admin.controller.ts:98`: the class is `@Roles("Admin", "Support")`. The mutations at `:304` (`POST team/invites`), `:352` (`POST roles`), `:367` (`PUT roles/:id`) and `:397` (`PATCH team/:id`) check only `@Permission("team.manage")`.
- `nestjs-backend/src/modules/admin/admin.service.ts:457`: `resolveStaffRole({ role: "Admin" })` returns `{ role: "Admin", staffRoleId: <system role> }` whoever the caller is.
- `app/(admin)/admin/team/page.tsx:54`: the role editor offers `{ value: "team", label: "Admin Team" }` as a toggle.

**Vulnerability.** An Admin creates a custom role, for example "Team lead", with the `team` section. Anyone holding that role is a `Support` member with `team.manage`. Nothing then stops them from granting a higher privilege than they hold. Compare `banners.manage`, `audit-logs` and `queues/retry`, which add `@Roles("Admin")` at the method level.

**Exploit scenario**

1. A Support moderator holds the "Team lead" role (sections: `team`, `reports`).
2. They call `POST /api/v1/admin/team/invites {"email":"attacker@example.com","role":"Admin"}`. The server returns 201 and sends a 72-hour invite.
3. They accept the invite (`POST /api/auth/staff/accept-invite`), which creates a new member with `role = Admin` and the system Super Admin staff role. They can now read audit logs, adjust credits, refund orders, manage pricing and deactivate other Admins (as long as one Admin remains).

There is also a quieter route: `PUT /admin/roles/<their own role id> {"sections":[...all]}` grants every section to their own role, because only `isSystem` roles are protected (`admin.service.ts:577`).

**Fix.** Make mutations of the team and its roles Admin-only, and enforce "never grant above your own role" in the services.

```ts
// nestjs-backend/src/modules/admin/admin.controller.ts
// Add @Roles("Admin") to each team/role MUTATION (handler-level metadata overrides the
// class-level @Roles("Admin","Support") because RolesGuard uses getAllAndOverride).
  @Roles("Admin")
  @Permission("team.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @Post("team/invites")
  async invite(/* unchanged */) { /* unchanged */ }
// Same for: DELETE team/invites/:id, POST roles, PUT roles/:id, DELETE roles/:id,
//           PATCH team/:id, POST team/:id/deactivate
```

```ts
// nestjs-backend/src/common/auth/permissions.ts
/** Never delegated through a staff role's sections: holding it lets a member create Admins. */
const ADMIN_ROLE_ONLY: ReadonlySet<Permission> = new Set(["team.manage"]);

export const permissionsForSections = (sections: readonly string[]): Permission[] => {
  const out = new Set<Permission>();
  for (const section of sections) {
    if (!isSection(section)) continue;
    for (const p of SECTION_PERMISSIONS[section]) if (!ADMIN_ROLE_ONLY.has(p)) out.add(p);
  }
  return [...out];
};
```

```ts
// nestjs-backend/src/modules/auth/staff-invites/staff-invites.service.ts  (invite(), first lines)
if (input.role === "Admin" && actor.role !== "Admin") throw new DomainError("FORBIDDEN");

// nestjs-backend/src/modules/admin/admin.service.ts  (changeRole(), after `next` is resolved)
if (actor.user.role !== "Admin" && (next.role === "Admin" || member.role === "Admin"))
  throw new DomainError("FORBIDDEN");
```

Super Admin panel: remove the `team` option from the custom-role editor (`app/(admin)/admin/team/page.tsx:54`), or show it disabled with the label "Super Admin only".

Data clean-up: find existing roles that hold the section, and any Admins created by non-Admins.

```sql
SELECT id, name FROM staff_roles WHERE 'team' = ANY(sections);
SELECT a.created_at, a.actor_member_id, a.actor_role, a.action, a.entity_id
  FROM audit_logs a
 WHERE a.action IN ('staff.invite','staff.role_change','staff.role_update','staff.role_create')
   AND a.actor_role <> 'Admin'
 ORDER BY a.created_at DESC;
```

**Verification**

1. New e2e test (`nestjs-backend/test/admin-team.e2e-spec.ts`): an Admin creates a role with `sections: ["team"]` and invites a Support member into it. That member's `POST /admin/team/invites {role:"Admin"}` must return 403. `PUT /admin/roles/:ownRoleId` must return 403. `GET /admin/me/permissions` must not list `team.manage`.
2. The existing Admin-path team tests still pass (`npm run test:e2e`).
3. Run the clean-up SQL above against production (read-only) and confirm it returns no unexpected rows.

---

### BE-02: Any staff account reads private KYC, selfie and minor media with no permission check or audit

**Areas:** Backend, Super Admin panel · **Severity:** High · **Status:** Confirmed

**Location**

- `nestjs-backend/src/modules/media/media.service.ts:227-238`: `get()` allows `media.ownerMemberId === user.id || isStaff(user) || (PUBLIC_MEDIA && READY)`.
- `nestjs-backend/src/modules/media/media.controller.ts`: `GET /api/v1/media/:id` has no `@Permission`.
- The intended control is `GET /api/v1/admin/media/:id/view` (`admin.controller.ts`, `@Permission("documents.view")`). It issues a **60-second**, **audited** link (`admin.service.ts` `viewDocument`).

**Vulnerability.** `isStaff()` is true for every non-member role. A Support account whose role opens only `dashboard` or `reports` can call the member endpoint instead of the admin one. It gets a **10-minute** presigned URL to any `PRIVATE_DOCS` or `PRIVATE_MEDIA` object: Aadhaar or PAN scans, selfies, guardian documents, minors' photos and auditions. No `documents.view` permission is needed and nothing is written to `audit_logs`. This defeats both the permission and the audit trail on the most sensitive personal data in the system (Aadhaar data and data of minors, with DPDP exposure).

**Exploit scenario.** A moderator with only the `reports` section reads a media ID from a report context or a 360° view. They call `GET /api/v1/media/<id>` and download the document. The access leaves no `documents.view` audit row, so review never sees it.

**Fix.** Remove the staff bypass. Staff already use the audited admin route (`lib/api/admin.ts:118`), so the admin UI keeps working.

```ts
// nestjs-backend/src/modules/media/media.service.ts
/** Owner, or anyone for public-bucket media. Staff use /admin/media/:id/view (audited). */
async get(user: AuthUser, mediaId: string): Promise<MediaView> {
  const media = await this.db.mediaAsset.findFirst({ where: { id: mediaId, deletedAt: null } });
  const allowed =
    media &&
    (media.ownerMemberId === user.id ||
      (media.bucket === "PUBLIC_MEDIA" && media.status === "READY"));
  if (!media || !allowed) throw new DomainError("MEDIA_NOT_FOUND");
  return this.view(media);
}
```

Then drop the now-unused `isStaff` import.

Optional tightening: `viewDocument` accepts any media ID. Restrict it to the kinds staff review (`KYC_DOC`, `SELFIE`, `VERIFICATION_DOC`, `AUDITION` for reports) and return `MEDIA_NOT_FOUND` for anything else.

**Verification**

1. Unit test in `media.service.test.ts`: a staff user requesting another member's `PRIVATE_DOCS` asset must get `MEDIA_NOT_FOUND`.
2. e2e test: a Support user without `documents.view` calls `GET /api/v1/media/:kycId` and gets 404. An Admin calls `GET /api/v1/admin/media/:kycId/view` and gets 200, and an `audit_logs` row with `action = 'documents.view'` exists.
3. Manual check: the verification-review page in the admin panel still previews documents.

---

## Phase 2: Medium (next sprint)

### BE-03: `..` segments escape the BFF's `/api/v1` prefix

**Areas:** Backend (BFF in the web app); affects all web surfaces · **Severity:** Medium · **Status:** Confirmed in source; end-to-end check below

**Location**

- `lib/server/backend-proxy.ts:243`: `const path = options.pathParts.map(encodeURIComponent).join("/")`.
- `app/api/v1/[...path]/route.ts` and `app/api/auth/[...path]/route.ts`.

**Vulnerability.** Next decodes every catch-all segment with `decodeURIComponent` (`node_modules/next/dist/shared/lib/router/utils/route-matcher.js:17-29`), so `%2e%2e` arrives as `..`. `encodeURIComponent("..")` returns `".."` unchanged. `fetch` then normalises dot segments. Checked locally: `new URL("http://api:5003/api/v1/../../metrics").href` gives `http://api:5003/metrics`.

The BFF can therefore be steered to any API path outside `/api/v1`, using its own network position (`BACKEND_URL` is often an internal address that the Nginx `/metrics` block does not sit in front of). Today the reachable internal routes are `/metrics`, `/health`, `/readyz` and `/livez`. Any internal-only route added later becomes public the same way.

**Exploit scenario.** `curl --path-as-is "https://truecasting.in/api/v1/%2e%2e/%2e%2e/metrics"` returns Prometheus output: route inventory, request rates, DB pool state and queue health. This is useful reconnaissance and timing data for abuse (see BE-04).

**Fix.** Reject dot segments and empty segments before building the URL.

```ts
// lib/server/backend-proxy.ts (top of proxyToBackend)
const SAFE_SEGMENT = /^(?!\.{1,2}$)[^/\\]+$/;
if (!options.pathParts.every((part) => SAFE_SEGMENT.test(part))) {
  return NextResponse.json(
    { success: false, error: { code: "NOT_FOUND", message: "Not found" } },
    { status: 404 },
  );
}
const path = options.pathParts.map(encodeURIComponent).join("/");
```

**Verification**

1. Unit test in `lib/server/backend-proxy.test.ts`: `pathParts: ["..","..","metrics"]` and `["."]` must give 404 without calling `fetch` (mock it).
2. Locally (`npm run dev` plus the API): `curl --path-as-is -i "http://localhost:3000/api/v1/%2e%2e/%2e%2e/metrics"` returns the metrics body before the fix and 404 after it.

---

### BE-04: `/metrics` has no authentication unless `METRICS_TOKEN` is set

**Area:** Backend · **Severity:** Medium (together with BE-03) · **Status:** Confirmed

**Location**

- `nestjs-backend/src/modules/health/health.controller.ts:58-72`: `@Public()`, and checks the token only `if (envConfig.METRICS_TOKEN)`.
- `nestjs-backend/src/config/env.validation.ts:299`: `METRICS_TOKEN` is optional, even in production.
- `/metrics` is excluded from rate limiting (`core/rate-limit/policies.ts`).

**Vulnerability.** The endpoint depends on an Nginx block that is not in this repository, and that block is bypassed through the BFF (BE-03). It is also open if the API host is reached directly. The mobile app calls `api.truecasting.in` directly, so the API is internet-facing.

**Fix.** Require the token in production, and keep the network block as a second layer.

```ts
// nestjs-backend/src/config/env.validation.ts
/** Bearer token for /metrics; required in production (the route is also blocked at the edge). */
METRICS_TOKEN: isLiveProduction ? secret("METRICS_TOKEN") : optionalSecret("METRICS_TOKEN"),
```

Better still, serve metrics only from the worker's health port (5010) or a separate listener that is not exposed publicly.

**Verification**

1. `env.validation.test.ts`: a production boot without `METRICS_TOKEN` throws.
2. `curl -i https://<api>/metrics` without the header returns 404. With `Authorization: Bearer $METRICS_TOKEN` it returns 200.

---

### BE-05: Uploaded videos keep GPS and device metadata

**Area:** Backend · **Severity:** Medium (privacy of talent, including minors' casting media shown to verified companies) · **Status:** Confirmed

**Location.** `nestjs-backend/src/modules/media/media.processor.ts:182-250` (`processVideo`). The original object is probed and a poster frame is extracted, but the file is never re-muxed. Images are re-encoded (EXIF and GPS removed, `:137-160`), but videos are not.

**Vulnerability.** Phone recordings carry location atoms: `com.apple.quicktime.location.ISO6709` and `©xyz` in MOV/MP4 `udta`/`meta`, along with device model and creation time. `SAMPLE_REEL` and `SHOWREEL` go to `PUBLIC_MEDIA` on the CDN, so anyone who views a talent profile can download the file and read where it was recorded, often the talent's home.

**Exploit scenario.** A company account, or anyone holding a public profile link, downloads a showreel and runs `ffprobe -show_format reel.mp4`, which prints `location: +17.3850+078.4867/`.

**Fix.** Re-mux without metadata (stream copy, so it is fast and lossless) and overwrite the original before marking the asset ready.

```ts
// nestjs-backend/src/modules/media/media.processor.ts — inside processVideo, after the duration check
const clean = path.join(dir, "clean");
await run(
  "ffmpeg",
  [
    "-v", "error", "-i", file,
    "-map", "0:v", "-map", "0:a?", "-c", "copy",
    "-map_metadata", "-1", "-map_metadata:s:v", "-1", "-map_metadata:s:a", "-1",
    "-map_chapters", "-1", "-movflags", "+faststart",
    "-f", media.mime === "video/quicktime" ? "mov" : "mp4", "-y", clean,
  ],
  { timeout: 120_000 },
);
await this.storage.putObject(media.bucket, media.objectKey, await fs.readFile(clean), media.mime);
// …then extract the poster from `clean` instead of `file`.
```

If ffmpeg is unavailable in staging or production, fail the asset (as the code already does for ffprobe) rather than publishing the raw file. Back-fill existing `SAMPLE_REEL`, `SHOWREEL` and `AUDITION` assets with a one-off worker job.

**Verification**

1. Fixture test: a small MP4 with an injected `location` tag (`ffmpeg -i in.mp4 -metadata location="+17.38+078.48/" -c copy tagged.mp4`). After processing, `ffprobe -show_entries format_tags` shows no `location` or `com.apple.*` keys.
2. Upload a real iPhone video in staging and confirm the same result on the CDN copy.

---

### BE-06: The staff MFA email-code fallback reduces MFA to mailbox control

**Areas:** Backend, Super Admin panel · **Severity:** Medium · **Status:** Confirmed

**Location**

- `nestjs-backend/src/modules/auth/mfa/mfa.service.ts:99` (`sendEmailCode`) and `:144` / `:158` (`verifyEmailCode`).
- `POST /api/auth/mfa/email-code` (`auth.controller.ts`).
- Password reset (`auth.service.ts` `requestPasswordReset` / `resetPassword`) sends its link to the **same mailbox**.

**Vulnerability.** For a staff account with TOTP enrolled, the second factor can be replaced by a code emailed to the account address, and the password can be reset through that same address. Anyone who controls the inbox (phishing, a reused mail password, a leaked session) gets both factors.

**Exploit scenario.** An attacker takes over `ops@company.com`, which belongs to an Admin. They request a password reset and set a new password. They sign in and receive an `mfaToken`. They call `POST /auth/mfa/email-code`, read the code from the same inbox, and complete `POST /auth/mfa/verify {emailCode}`. They now hold a full Super Admin session without ever touching the authenticator.

**Fix (recommended).** Remove the email fallback for staff. Recovery codes already cover a lost device. Add an Admin-assisted MFA reset that is audited and requires a second Admin.

```ts
// nestjs-backend/src/modules/auth/mfa/mfa.service.ts — verifyChallenge()
if (input.emailCode) throw new DomainError("MFA_CODE_INVALID"); // email fallback retired for staff
```

Then delete `sendEmailCode`, the `mfa/email-code` route, the `emailCode` field in `mfaVerifySchema`, and the staff sign-in UI option.

**Minimum fix, if the fallback must stay**

- Refuse email codes for 72 hours after `passwordChangedAt`.
- Refuse them for `role === "Admin"`.
- Notify every Admin when an email code is used (outbox notification plus a `Logger.security` entry).

**Verification**

1. e2e test: a staff member with TOTP enrolled who sends `POST /auth/mfa/verify {emailCode}` gets 401 `MFA_CODE_INVALID`. With `{code: <valid TOTP>}` they get 200.
2. e2e test (minimum-fix variant): reset the password, then try an email code; it must be refused.

---

### MOB-01: Chat and profile cache stored unencrypted in MMKV and included in Android backups

**Area:** Mobile app · **Severity:** Medium · **Status:** Confirmed

**Location**

- `my-expo-app/src/lib/storage.ts:33`: `createMMKV({ id: 'true-casting' })` has no `encryptionKey`.
- `my-expo-app/src/api/queryClient.ts:60-72`: the persisted roots include `me` (phone, email), `talent-me` (date of birth, guardian), `chat` (message bodies), `applications` and `wallet`.
- `my-expo-app/android/app/src/main/AndroidManifest.xml`: `android:allowBackup="true"`. The backup rules come from `expo-secure-store` and exclude only the SecureStore files, so the MMKV directory is backed up. (This file is generated by CNG; the source of truth is `app.config.ts:60`.)

**Vulnerability.** Tokens are handled well: the access token is kept in memory and the refresh token in Keychain/Keystore with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. But the offline cache stores private chats and personal data in plaintext. That cache is copied into Google cloud backups, device-to-device transfers, and `adb backup` on debuggable or older devices. It can also be read on a rooted or compromised device.

**Fix**

```ts
// my-expo-app/src/lib/storage.ts
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const KEY_NAME = 'tc.mmkvKey';
function encryptionKey(): string {
  const existing = SecureStore.getItem(KEY_NAME);
  if (existing) return existing;
  // 32 hex chars = 32 bytes for AES-256 (react-native-mmkv 4.x key length rule).
  const created = Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
  SecureStore.setItem(KEY_NAME, created, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
  return created;
}

function createStore(): KeyValueStore {
  try {
    const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    // New id: the old plaintext store is only a cache, so delete it instead of migrating.
    createMMKV({ id: 'true-casting' }).clearAll();
    return createMMKV({ id: 'true-casting-v2', encryptionKey: encryptionKey(), encryptionType: 'AES-256' });
  } catch (error) {
    /* unchanged in-memory fallback */
  }
}
```

```ts
// my-expo-app/app.config.ts — android block
android: {
  package: bundleId,
  allowBackup: false,
  // …unchanged
},
```

Also consider dropping `chat` from `PERSISTED_ROOTS`. Message history can be fetched again when the app opens.

**Verification**

1. Build a release APK (`eas build -p android --profile preview`). Check that the merged manifest has `android:allowBackup="false"`.
2. On an emulator: `adb shell run-as in.truecasting.app.staging ls files/mmkv`. Pull `true-casting-v2` and check that `strings` shows no message text or phone numbers.
3. Run `adb backup` (API ≤ 30 emulator) or `bmgr backupnow` and confirm the app is excluded.

---

## Phase 3: Low (backlog, batch into one hardening release)

### BE-07: Presigned PUT stays valid after processing (content swap after sanitising)

**Area:** Backend · **Severity:** Low · **Status:** Confirmed

**Location**

- `nestjs-backend/src/modules/media/media.policy.ts:134`: `UPLOAD_URL_TTL_SECONDS = 15 * 60`.
- `media.processor.ts`: the sanitised image is written back to the **same** `objectKey` the client uploaded to.

**Vulnerability.** The upload URL keeps working for 15 minutes regardless of the asset's state. An owner can let processing finish (magic bytes checked, EXIF removed, status `READY`) and then PUT different bytes to the same key. The CDN then serves content that was never checked or sanitised. The signed `Content-Type` still applies, so this is mainly a moderation bypass.

**Fix.** Write processed output to a new, server-only key and delete the upload key.

```ts
// media.processor.ts — processImage(): write to a derived key, then repoint the row
const finalKey = `${media.objectKey}.clean.${format === "jpeg" ? "jpg" : format}`;
await this.storage.putObject(media.bucket, finalKey, sanitised, sanitisedMime);
await this.storage.deleteObject(media.bucket, media.objectKey).catch(() => undefined);
// finish(media, { …, objectKey: finalKey })  — add objectKey to the finish() update
```

Apply the same change in `processVideo` (BE-05 output) and for PDFs (copy to a final key).

**Verification.** In a unit test, after `process()`, `mediaAsset.objectKey` differs from the presigned upload key, and the upload key has been deleted from the memory storage adapter.

---

### BE-08: `z.url()` accepts `javascript:` and `data:` URLs

**Areas:** Backend, User dashboard, Super Admin panel · **Severity:** Low (a stored-XSS sink; no current UI renders these values as links) · **Status:** Confirmed

**Location**

- `nestjs-backend/src/modules/company/dto/company.dto.ts:11` (`website`).
- `nestjs-backend/src/modules/talent/dto/talent.dto.ts:87` (social `profileUrl`).
- Local check with zod 4.6.7: `z.url().safeParse("javascript:alert(document.domain)//x").success === true`, and the same for `data:text/html,…`.
- Display: `app/(admin)/admin/verifications/[type]/[id]/page.tsx:78` shows `website` as text today, and mobile `company/(tabs)/profile.tsx` strips the scheme. The moment someone wraps either value in `<a href>`, it becomes stored XSS against Admins.

**Fix.** Restrict URL schemes at the API boundary, once, and reuse the helper.

```ts
// nestjs-backend/src/common/dto/common.dto.ts
export const httpsUrl = z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).max(300);

// company.dto.ts / talent.dto.ts
website: httpsUrl.nullish(),
profileUrl: httpsUrl.nullish(),
```

Add a web helper for any future link rendering (`lib/safe-href.ts`): return the URL only if `new URL(v).protocol` is `https:` or `http:`, otherwise `undefined`. Back-fill: `UPDATE company_profiles SET website = NULL WHERE website !~* '^https?://';` and `UPDATE social_accounts SET profile_url = NULL WHERE profile_url !~* '^https?://';`.

**Verification.** A DTO unit test rejects `javascript:` and `data:` and accepts `https://brand.in`.

---

### BE-09: Per-account lockout allows targeted lockout of password sign-in

**Area:** Backend · **Severity:** Low · **Status:** Confirmed

**Location.** `nestjs-backend/src/modules/auth/auth.service.ts:353` (`recordFailure`). Members are locked by account (`failedAttempts`, then `lockUntil` for 15 minutes) regardless of IP. Staff are already keyed by (account, IP) through `staffLockKey()` at `:319`.

**Exploit scenario.** An attacker who knows a company's sign-in email sends 5 wrong passwords every 15 minutes from one IP. The `signIn` limit of 10 per 15 minutes per IP plus identifier allows that, so the real owner is locked out of password sign-in indefinitely. Phone OTP still works, which limits the impact.

**Fix.** Use the staff scheme (a progressive delay keyed by `memberId + IP`) for members too. Keep a much higher per-account ceiling (for example 50 per hour) as a global brute-force cap. When `CAPTCHA_PROVIDER` is a real provider, require a captcha after 3 failures.

**Verification.** e2e test: 5 failures from IP A, then sign-in from IP B with the correct password succeeds. Past the global ceiling, sign-in is refused from every IP.

---

### BE-10: The backend `.dockerignore` does not exclude `.env.production` or `.env.*`

**Area:** Backend · **Severity:** Low · **Status:** Confirmed

**Location.** `nestjs-backend/.dockerignore` lists `.env` and `.env.local` only. The build stage runs `COPY . .` (`nestjs-backend/Dockerfile`), so `.env.production` and any `.env.docker` enter the build context and the builder layers. The runtime stage does not copy them, but build caches and CI layer exports keep them.

**Fix**

```gitignore
# nestjs-backend/.dockerignore
.env
.env.*
!.env.example
```

**Verification.** Run `docker build --target build -t tc-build nestjs-backend && docker run --rm tc-build ls -a /app | grep env`. Only `.env.example` should be listed.

---

### BE-11: `thread.join` has no throttle and there is no per-member socket cap

**Area:** Backend (WebSocket) · **Severity:** Low · **Status:** Confirmed

**Location**

- `nestjs-backend/src/modules/chat/chat.gateway.ts:182`: every `thread.join` runs a DB lookup with no throttle. `message.send` is limited (`chatSend`) and `typing` is throttled.
- `core/realtime/redis-io.adapter.ts`: there is no cap on concurrent sockets per member.

**Fix.** Throttle joins per socket, for example with a `chatJoin` policy (`{ windowMs: MINUTE, limit: 60 }`, key `member`) consumed in `join()`. Also refuse a handshake when the `presence:{memberId}` counter is above a cap, for example 10.

```ts
// chat.gateway.ts — join()
const limit = await this.limiter.consume("chatJoin", (socket.data as SocketData).member.id);
if (!limit.allowed) throw new AppError("Too many requests", 429, "RATE_LIMITED");
```

**Verification.** A gateway e2e test: 61 joins in one minute; the 61st ack is `{ ok:false, error.code:"RATE_LIMITED" }`.

---

### WEB-01: CSP `frame-src` and `img-src` allow any HTTPS origin

**Areas:** Landing page, User dashboard, Super Admin panel · **Severity:** Low · **Status:** Confirmed

**Location**

- `proxy.ts:106`: `"frame-src 'self' https:"`.
- `img-src … https:` and `media-src … https:`.

**Vulnerability.** The script policy is strong (nonce plus `strict-dynamic`). But if markup injection ever happens, the attacker can frame any phishing page inside the app, and `img-src https:` gives an exfiltration channel through image URLs.

**Fix.** List the origins actually used. That is the media CDN and the upload endpoint (already computed as `mediaOrigins`), plus any embed host such as YouTube for reels if one is used.

```ts
`img-src ${unique(["'self'", "data:", "blob:", ...mediaOrigins])}`,
`media-src ${mediaSrc}`,
`frame-src ${unique(["'self'", ...listOrigins(process.env.CSP_FRAME_ORIGINS)])}`,
```

Use a stricter policy on the admin host (`frame-src 'none'`).

**Verification.** `curl -sI https://<site>/ | grep -i content-security-policy` shows no bare `https:`. Click through feed, profile, chat and admin pages with DevTools open; there should be no CSP violations.

---

## Phase 4: Needs validation (deployment facts not in the repository)

None of these items has a severity. Each names the fact to confirm and how to check it safely, using your own account in staging.

| ID | Area | What to confirm | How to check | If false, do this |
| --- | --- | --- | --- | --- |
| NV-01 | Backend | Exactly **one** reverse proxy sits in front of the API, and it **overwrites** `X-Forwarded-For`. Otherwise `trustProxy: hop < 1` (`bootstrap/http-app.ts:61`) trusts a client-supplied XFF, which defeats the IP rate limits on OTP, sign-in and contact. | From outside, run `curl -H "X-Forwarded-For: 1.2.3.4" https://api…/api/v1/health`. Then check the API access log: the client IP must be your real IP. | Set `TRUST_PROXY_CIDRS` to the proxy's network. Set `BFF_SHARED_SECRET` on both the web app and the API so the browser IP is HMAC-signed. |
| NV-02 | Super Admin panel | Production sets `NEXT_PUBLIC_ADMIN_URL` and does **not** set `ADMIN_ON_MAIN_HOST=true`. If the admin URL is unset, `proxy.ts:166` serves `/admin` and `/auth/staff` on the public marketing origin, so any landing-page XSS shares an origin with the admin session. | `curl -I https://truecasting.in/admin` should return 404. `curl -I https://admin.truecasting.in/` should return 200 with `X-Robots-Tag: noindex`. | Set the variable. Consider failing the build when `NODE_ENV=production` and the variable is missing. |
| NV-03 | Backend | Production Redis instances require AUTH (ACL user) and TLS, and are not reachable from the internet. Postgres uses a least-privilege app role, with no `SUPERUSER` or `CREATEROLE`, and migrations run under a separate role. `docker-compose.yml` runs Redis with no password, which is fine bound to localhost but not as a template. | Check `REDIS_*_URL` uses `rediss://user:pass@…`. Run `SELECT rolsuper, rolcreaterole FROM pg_roles WHERE rolname = current_user;` as the app user. | Add ACLs and TLS. Split `DATABASE_URL` (app role) from `DIRECT_URL` (migration role). |
| NV-04 | Backend | Nginx (or Coolify/Traefik) blocks `/metrics` and does not expose `/api/v1/dev/*` or `/api/v1/openapi.json`. Both are already refused in code when `DEPLOY_ENV=production`, so this is defence in depth. | `curl -i https://api…/metrics` returns 403 or 404. | Add the edge rules, and fix BE-04 regardless. |
| NV-05 | Backend | The B2 buckets: `PRIVATE_DOCS` and `PRIVATE_MEDIA` are `allPrivate`. File listing is disabled on the public bucket. Bucket CORS allows only the web origins, with `PUT` for uploads. The B2 application key is scoped to these buckets only, with no `deleteBuckets` or `writeKeys`. | B2 console, or `b2 bucket get <name>` and `b2 key list`. | Narrow the key's capabilities and bucket scope, and rotate it. |
| NV-06 | All | Production secrets differ from the development ones. `JWT_ACCESS_SECRET`, `ENCRYPTION_KEYS`, `HMAC_PEPPER`, `B2_*`, `RESEND_API_KEY` and the seeded Super Admin password must not be the values in the local `.env` files. The local `nestjs-backend/.env.production` is a byte-for-byte copy of `.env`. Staging uses `DEPLOY_ENV=staging`, so fake payments and the public fake-checkout are enabled there; staging must not hold real user data. | Compare secret fingerprints (for example the first 6 characters of `sha256`) between environments. Check that the seeded Admin has MFA enrolled and has changed the password. | Rotate. Then the JWT-secret rotation path (`JWT_ACCESS_SECRET_PREVIOUS`) lets live sessions survive. |

---

## Phase 5: Mobile hardening (no exploit demonstrated)

### MOB-02: Certificate pinning

**Location.** No pinning exists anywhere in `my-expo-app/`. All traffic is HTTPS to `api.truecasting.in`, and cleartext is enabled only in the debug manifest.

**Recommendation.** The app uploads KYC documents and carries 60-day refresh tokens. Pin the **SPKI hash** of the API's intermediate CA plus one backup key, using a config plugin (for example `react-native-ssl-public-key-pinning`) and only in the `production` profile. Plan the rotation before shipping: a wrong pin bricks the app until users update. Use pinning together with the `force-update` screen, not instead of it.

**Verification.** On a test device with a MITM proxy and a user-installed CA, the production build's API calls fail and the preview build's still work.

### MOB-03: Release build settings

**Location**

- `android/app/build.gradle:117-118`: `minifyEnabled` and `shrinkResources` default to `false`.
- `SYSTEM_ALERT_WINDOW` is in the main manifest.
- `app.config.ts`: `EXPO_PUBLIC_API_URL` can override the production URL with an `http://` value.

**Recommendation**

```ts
// app.config.ts
if (APP_ENV === 'production' && !apiUrl.startsWith('https://'))
  throw new Error('Production builds must use an https API URL');

plugins: [
  // …
  ['expo-build-properties', {
    android: { enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true },
  }],
],
android: { /* … */ blockedPermissions: ['android.permission.RECORD_AUDIO_BACKGROUND', 'android.permission.SYSTEM_ALERT_WINDOW'] },
```

Hermes bytecode is already on, which gives basic obfuscation. R8 shrinks and obfuscates the Java/Kotlin layer. Make sure `expo-dev-client` is excluded from the production profile; `developmentClient` is set only in `development`, which is correct.

**Verification.** `aapt dump permissions app-release.apk` does not list `SYSTEM_ALERT_WINDOW`. `unzip -l` shows an obfuscated `classes.dex` and a mapping file in the build output. `APP_ENV=production EXPO_PUBLIC_API_URL=http://x npx expo config` throws.

### MOB-04: Screen-capture protection on all document screens

**Location.** `usePreventScreenCapture()` is used only in `src/features/onboarding/KycForm.tsx:138`.

**Recommendation.** Add it to the guardian-consent document step, selfie capture, the company business-proof upload, and the screen that displays a talent's own KYC status with document previews. Do not add it to chat; users expect to be able to screenshot conversations.

### MOB-05: Validate IDs in deep links

**Location.** `src/lib/deepLinks.ts`: `id` from `truecasting://…/<id>` is placed into the route unchecked. Any app or website can open the `truecasting://` scheme. The mapping is a closed switch and the API checks ownership, so the risk is low.

**Recommendation**

```ts
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const [section, rawId] = match[1].split('/');
const id = rawId && UUID.test(rawId) ? rawId : undefined;
```

Make sure no screen performs a state-changing action on open from a deep link alone. Confirmation must stay user-initiated.

**Verification.** A unit test in `src/lib/__tests__/deepLinks.test.ts`: `truecasting://chat/../../x` and `truecasting://chat/abc?x=1` fall back to the list routes.

---

## 6. Tasks by area

| Area | Phase 1 | Phase 2 | Phase 3 | Phase 4–5 |
| --- | --- | --- | --- | --- |
| **Backend (API, worker, BFF)** | BE-01 (guards and services), BE-02 | BE-03, BE-04, BE-05, BE-06 | BE-07, BE-08 (DTOs), BE-09, BE-10, BE-11 | NV-01, NV-03, NV-04, NV-05, NV-06 |
| **Landing page** | – | BE-03 (BFF is shared) | WEB-01 | NV-02 |
| **User dashboard (talent and company web)** | – | – | BE-08 (safe-href helper), WEB-01 | – |
| **Super Admin panel** | BE-01 (remove the "Admin Team" toggle from the role editor; run the clean-up SQL), BE-02 | BE-06 (remove the email-code option from staff sign-in) | WEB-01 (`frame-src 'none'` on the admin host) | NV-02 |
| **Mobile app** | – | MOB-01 | – | MOB-02, MOB-03, MOB-04, MOB-05 |

No vulnerability specific to the landing page was found. It renders only static and public API data. JSON-LD is escaped (`components/seo/json-ld.tsx`). The only `dangerouslySetInnerHTML` uses are that file and a static brand-colour style block (`app/layout.tsx:194`).

## 7. Controls verified as correct (do not regress)

Covered by the rule in `AI_CONTEXT.md` ("do not weaken the auth layer"):

- **Tokens**
  - HS256 with fixed algorithms, issuer and audience checks, and `kid` rotation.
  - The access token carries `sid` and `sv` and is checked against a live session snapshot on every request (`jwt-auth.guard.ts`), so revocation takes effect immediately.
  - The MFA token has its own audience, so it cannot be used as an access token.
- **Refresh**
  - Opaque 256-bit tokens, SHA-256 at rest.
  - Atomic claim on rotation, reuse detection that revokes the whole family, and a 10-second grace window.
  - Fixed absolute lifetime; staff idle timeout of 30 minutes.
  - Web uses an HttpOnly cookie scoped to `/api`, with SameSite and Secure derived per deployment. Mobile keeps the token in the body and in Keychain/Keystore.
- **Sign-out**: per family and everywhere (`sessionVersion` bump plus socket disconnect over Redis pub/sub).
- **Passwords and lockout**
  - Argon2id (64 MB, t=3) with rehash on parameter change.
  - A dummy hash for unknown accounts, so timing does not reveal registration.
  - Anti-enumeration replies on reset and resend.
  - Staff lockout keyed by (account, IP).
- **OTP (beyond the out-of-scope code)**: HMAC with a pepper, a Lua counter for 5 attempts per code, single-use consumption, per-phone, per-device and per-IP limits that fail closed, and staff blocked from OTP sign-in.
- **MFA**: TOTP with replay protection on the time step, Argon2-hashed single-use recovery codes, and a challenge that is consumed exactly once.
- **Authorisation**
  - The global guard chain (origin, IP rate limit, JWT, roles, access, member rate limit) with `@Public()` as an explicit opt-out.
  - Ownership checks on listings, applications, chat threads, shortlists, sessions and media writes.
  - Minors hidden from unverified companies.
  - Support members cannot act on staff accounts, and there is a last-Admin guard.
- **Input**
  - Strict zod DTOs on every route.
  - All raw SQL uses `Prisma.sql` tagged templates; there is no `$queryRawUnsafe`.
  - Body limit of 100 KB on the API and 1 MB on the BFF.
  - No server-side URL fetching (post links are host-allow-listed and never fetched), so no SSRF surface was found.
- **Uploads**: presigned with a signed `Content-Type`, a size check by HEAD after upload, magic-byte sniffing, images re-encoded with EXIF removed, `execFile` (no shell) for ffmpeg, and no SVG.
- **Payments**: HMAC webhook over the raw body, idempotent event storage, a check that the captured amount equals the order total, and fake checkout refused when `DEPLOY_ENV=production`.
- **Headers and CORS**
  - API: Helmet with `default-src 'none'`, HSTS in production, frameguard, and a strict credentialed CORS allow-list.
  - Web: a nonce-based CSP with `strict-dynamic`, COOP, `nosniff` and a Permissions-Policy.
  - The BFF strips client-supplied XFF and BFF-owned headers, checks Origin on mutations, and removes the refresh token from auth bodies.
- **Errors and logging**: 5xx messages masked in production, stack traces refused in production at boot, and pino with key-based redaction of tokens, passwords, phones, emails and message text.
- **Secrets**: no `.env` files have ever been committed (checked across all of git history). Production boot fails fast on placeholder secrets, non-HTTPS URLs and unsafe adapters. CI runs an OSV dependency audit.
- **Web storage**: the access token lives in module memory only. `localStorage` holds only a session-absent hint, the device ID and cookie consent.

## 8. Suggested order of work

1. **Day 1:** BE-01 (decorators, service checks, UI toggle, clean-up SQL) and BE-02, each with its e2e test. Deploy.
2. **Week 1:** BE-03 and BE-04 together (both a few lines), then BE-06, then BE-05 with the back-fill job.
3. **Week 2:** MOB-01 in the next app release, with `allowBackup: false`. Work through the NV-01 to NV-06 checks with whoever owns the infrastructure.
4. **Hardening release:** BE-07 to BE-11, WEB-01, MOB-03 to MOB-05. Plan MOB-02 (pinning) together with the force-update flow.

After each phase, run the checks in `AI_CONTEXT.md` (API: `npx tsc --noEmit; npm run lint; npm run test:unit; npm run test:e2e`; web and mobile as listed), and update `docs/API.md` for the removed `mfa/email-code` route and the Admin-only team mutations.
