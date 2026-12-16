# Security validation runbook

Deployment checks that the repository cannot prove (NV-01 to NV-06 in
[`../plans/SECURITY_REMEDIATION.md`](../plans/SECURITY_REMEDIATION.md)), the
production data clean-up that goes with the remediation release, and the plan
for certificate pinning (MOB-02). Run the checks against **staging with your own
account**; the commands only read.

## 1. Release steps (once, in this order)

1. Set the new production variables before deploying: `METRICS_TOKEN` (api and
   worker, 32+ random characters; the api refuses to boot without it) and, for
   previews that embed other sites, `CSP_FRAME_ORIGINS`. Confirm
   `NEXT_PUBLIC_UPLOAD_ORIGINS` lists the storage endpoint: private documents and
   videos are no longer allowed from "any https origin" in the CSP.
2. Deploy. `prisma migrate deploy` runs two data migrations:
   `…staff_roles_drop_team_section` (removes the `team` section from custom roles)
   and `…urls_http_only` (clears stored `website` / `profile_url` values that are
   not http(s)).
3. Point Prometheus at `/metrics` on the api and on the worker port (5010) with
   `Authorization: Bearer $METRICS_TOKEN`.
4. The worker back-fills videos stored before metadata stripping
   (`media.sanitize-legacy`, every 10 minutes, 25 per run). Watch it drain:

   ```sql
   SELECT count(*) FROM media_assets
    WHERE kind IN ('SAMPLE_REEL','SHOWREEL','AUDITION') AND status = 'READY'
      AND deleted_at IS NULL AND object_key NOT LIKE '%.clean.%';
   ```

   It must reach 0. A video that cannot be re-muxed ends `FAILED`
   (`processing_error`) and the member is asked to upload it again. The job skips
   itself when `ffmpeg` / `ffprobe` are missing from the worker image.
5. Rebuild the mobile app (`expo prebuild --clean` if you keep a local `android/`
   folder: it is generated, so the old manifest still has `allowBackup="true"`).

## 2. Clean-up queries after the release (read-only)

Roles that still list the section, and anything an under-privileged actor did to
the team (BE-01). Both should return no unexpected rows.

```sql
SELECT id, name FROM staff_roles WHERE 'team' = ANY(sections);
SELECT a.created_at, a.actor_member_id, a.actor_role, a.action, a.entity_id
  FROM audit_logs a
 WHERE a.action IN ('staff.invite','staff.role_change','staff.role_update','staff.role_create')
   AND a.actor_role <> 'Admin'
 ORDER BY a.created_at DESC;
```

Document access that bypassed the audit trail (BE-02) cannot be reconstructed:
the old member endpoint wrote no log. Treat KYC and selfie links issued to staff
before this release as having been available without review.

## 3. Checks (NV-01 to NV-06)

| ID | Confirm | Check | If it fails |
| --- | --- | --- | --- |
| NV-01 | One reverse proxy sits in front of the api and **overwrites** `X-Forwarded-For`. | `curl -H "X-Forwarded-For: 1.2.3.4" https://api…/api/v1/health`, then read the api access log: the client IP must be yours, not `1.2.3.4`. | Set `TRUST_PROXY_CIDRS` to the proxy network. Set `BFF_SHARED_SECRET` on the web app and the api (the api refuses to boot in production without it). |
| NV-02 | The admin host is separate. | `curl -I https://truecasting.in/admin` → 404. `curl -I https://admin.truecasting.in/` → 200 with `X-Robots-Tag: noindex`. | Set `NEXT_PUBLIC_ADMIN_URL`; leave `ADMIN_ON_MAIN_HOST` unset. `proxy.ts` already answers 404 for `/admin` and `/auth/staff` on the main host in production when the admin URL is missing (covered by `lib/server/csp.test.ts`). |
| NV-03 | Redis needs AUTH and TLS and is not public; Postgres uses a least-privilege app role. | `REDIS_*_URL` starts with `rediss://user:pass@`. As the app user: `SELECT rolsuper, rolcreaterole FROM pg_roles WHERE rolname = current_user;` → both `f`. | Add Redis ACL users and TLS. Split `DATABASE_URL` (app role) from `DIRECT_URL` (migration role). `docker-compose.yml` is local-only and says so. |
| NV-04 | The edge blocks `/metrics`; `/api/v1/dev/*` and `/api/v1/openapi.json` are not exposed. | `curl -i https://api…/metrics` → 403/404 at the edge, and 404 from the api without the bearer token. | Add the edge rules. The token is the second layer (BE-04). |
| NV-05 | B2: `PRIVATE_DOCS` and `PRIVATE_MEDIA` are `allPrivate`, listing is off on the public bucket, bucket CORS allows only the web origins (`PUT`), and the application key is scoped to these buckets with no `deleteBuckets` / `writeKeys`. | B2 console, or `b2 bucket get <name>` and `b2 key list`. See [`b2-setup.md`](b2-setup.md). | Narrow the key's capabilities and bucket scope, then rotate it. |
| NV-06 | Production secrets differ from development ones: `JWT_ACCESS_SECRET`, `ENCRYPTION_KEYS`, `HMAC_PEPPER`, `B2_*`, `RESEND_API_KEY`, `METRICS_TOKEN`, `BFF_SHARED_SECRET`, and the seeded Super Admin password. The local `.env.production` has been a copy of `.env`. Staging (`DEPLOY_ENV=staging`) has fake payments, so it must hold no real user data. | Compare fingerprints between environments: `printf %s "$VALUE" \| sha256sum \| cut -c1-6`. Check that the seeded Admin enrolled MFA and changed the password. | Rotate. `JWT_ACCESS_SECRET_PREVIOUS` keeps live sessions valid during the JWT rotation. |

## 4. Certificate pinning plan (MOB-02)

Not shipped in the app yet, on purpose: a wrong pin stops every installed app
from reaching the api until users update, and the pins have to come from the
certificate that production actually serves. Do it as its own release:

1. **Collect pins.** For `api.truecasting.in`, take the SPKI SHA-256 of the
   current intermediate CA **and one backup key** that is not yet in use (a
   second CA, or a spare key pair kept offline):

   ```sh
   openssl s_client -connect api.truecasting.in:443 -showcerts </dev/null 2>/dev/null \
     | awk '/BEGIN CERT/{n++} n==2' | openssl x509 -pubkey -noout \
     | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64
   ```

2. **Library.** `react-native-ssl-public-key-pinning` through its config plugin,
   initialised once at start-up, **only** when `APP_ENV=production` and
   `EXPO_PUBLIC_API_PINS` (comma-separated pins) is set. No pins, no pinning:
   preview and development builds stay unpinned.
3. **Rotation first.** Ship the new backup pin in an app release, wait until the
   `force-update` screen threshold covers the old versions (see
   `app/(system)/force-update.tsx`), and only then change the server certificate
   chain. Never rotate to a key that no released app version pins.
4. **Test on a device** with a MITM proxy and a user-installed CA: the production
   build's api calls must fail and the preview build's must work.

## 5. Re-running the checks after changes

API: `npx tsc --noEmit; npm run lint; npm run test:unit; npm run test:e2e`.
Web: `npm run type-check; npm run lint; npm test`. Mobile: `npm run typecheck;
npm run lint; npm test` (see `AI_CONTEXT.md`).

## 6. Two-factor authentication

Rollout order (auth-security plan, section 8):

1. Back up. Apply migration `20261210000100_auth_security` (it only adds). Never against the shared development database without the owner's approval.
2. Set `ADMIN_URL` and confirm `RESEND_API_KEY` (production refuses to boot without it), then deploy the API **and the worker** together with `FEATURE_MEMBER_MFA` off. Existing staff sessions and authenticators keep working.
3. Deploy web and admin. Every Super Admin enrols an authenticator, then turn on "Require two-factor for Super Admins" in the team page.
4. Release the mobile app (1.1.0). Set `min_version_android` and `min_version_ios` to it in App controls.
5. When old app versions are gone, turn on the `memberMfa` flag.
6. Watch for a week: `mfa.failed`, `mfa.locked`, `password.reset_requested` in Audit and events, the `auth` queue delay, email failures.

**Rollback.** Turn `memberMfa` off: no new enrolments, enrolled members still work. Reverting the API is safe only until the first
EMAIL enrolment or the first member enrolment. After that **do not go back to the old API**: it checks 2FA only for staff, so member
2FA would silently stop and an EMAIL staff account could not verify. Roll forward. The new columns stay.

**Break-glass for a sole Super Admin** (lost device and lost recovery codes; needs shell access to the server):

```powershell
cd nestjs-backend
npm run admin:reset-mfa -- --email admin@example.com --reason "Lost phone and recovery codes"             # prints what it would do
npm run admin:reset-mfa -- --email admin@example.com --reason "Lost phone and recovery codes" --confirm   # does it
```

It clears 2FA, replaces the password with random bytes, ends every session and writes an audit row (`mfa.admin_reset`, actor
`SYSTEM`, with the reason). Then use "Forgot password" for that address and enrol again. Other cases use the team page: a
Super Admin resets a staff member's 2FA with a reason (never their own).

Manual checks on staging: Google Authenticator, Microsoft Authenticator and 1Password (QR and manual key); real email delivery to Gmail
and Outlook; iOS and Android code autofill; a screen reader on the code input; Hindi and Telugu copy.
