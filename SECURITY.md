# Security Policy

## Supported versions

Only the latest release of `main` receives security fixes.

## Reporting a vulnerability

Do **not** open a public issue for anything security-relevant.

1. Email the address published in [`.well-known/security.txt`](public/.well-known/security.txt).
2. Include reproduction steps, affected endpoints, and (if possible) a PoC.
3. You will receive an acknowledgement within 72 hours and a fix or mitigation
   plan within 14 days for confirmed issues.

Please give us a reasonable coordination window (90 days) before public
disclosure.

## Scope

In scope:

- The API (`nestjs-backend/`) and the Next.js web/BFF.
- Authentication, session, refresh-rotation, email-verification, password-reset and role-check logic.
- The Prisma schema and migrations.

Out of scope:

- Volumetric denial of service without a concrete application defect.
- Self-XSS or attacks requiring a malicious browser extension.
- Social engineering of hosting/e-mail providers.
- Findings caused by deploying with known-weak configuration (e.g. reusing
  example secrets, disabling CORS checks, running over plain HTTP in
  production).

## Security model in brief

- **Password hashing**: Argon2id (64 MB / t=3 / p=1) with transparent rehash on
  sign-in when parameters drift.
- **Sessions**: 15-minute HS256 access tokens (pinned algorithm, iss/aud
  verified) + opaque 256-bit refresh tokens stored only as SHA-256 hashes,
  single-use rotation, family revocation on reuse, and `sessionVersion`
  global invalidation. Every request re-checks the member and the live session.
- **Email tokens**: verification and reset tokens are random, stored hashed,
  single-use and expiring; a reset revokes every session.
- **Cookies**: refresh token in an HttpOnly, SameSite/Secure-flagged cookie;
  never accepted from request bodies.
- **Rate limiting**: global per-IP limit plus stricter limits on sign-in,
  sign-up, email actions and token redemption (in-process; use a shared store
  when running several instances).
- **Validation**: zod DTOs through the global validation pipe; unknown
  shapes are rejected.
- **CSRF**: trusted `Origin`/`Referer` required on state-changing auth routes.
- **Headers**: CSP, HSTS, frame-deny, nosniff, referrer policy, restrictive
  Permissions-Policy on all services.
- **Logging**: structured request logs with request IDs; credentials, tokens
  and recipient addresses are never logged.

## Hardening checklist before going live

- [ ] Set a random `JWT_ACCESS_SECRET` (32+ characters); production boot
      rejects placeholders.
- [ ] Serve exclusively over HTTPS (cookies and HSTS are Secure-flagged).
- [ ] Set `CORS_ALLOWED_ORIGINS` to your real frontend origins only.
- [ ] Keep `EXPOSE_STACK_TRACES` unset; production boot refuses `true`.
- [ ] Configure `RESEND_API_KEY` / `EMAIL_FROM_ADDRESS` and keep
      `EMAIL_VERIFICATION_REQUIRED=true`.
- [ ] Remove `SEED_ADMIN_PASSWORD` from the environment after the first admin exists.
- [ ] Back up PostgreSQL and test restores.

## CSP on the marketing site

The marketing pages (`app/(landing)`) are prerendered so a CDN can cache them. A per-request nonce cannot exist in cached HTML, so `proxy.ts` serves those paths `script-src 'self' 'unsafe-inline'` (their inline scripts are Next.js's own bootstrap and flight data), with `experimental.sri` pinning every external bundle by SHA-256 hash. The auth, member, company and admin surfaces keep the nonce + `strict-dynamic` policy and render per request. Review this split before each release; if it is not acceptable, revert `proxy.ts` to a nonce on every path and restore `export const dynamic = "force-dynamic"` in `app/(landing)/layout.tsx`.

## Sign-in security

- **Two-factor authentication** is available as an authenticator app or an emailed code, and applies after every
  first factor (password, phone code, Google). Super Admins must use the authenticator app. Email is never a
  fallback for an authenticator account; recovery codes are the only fallback.
- **Password reset** never reveals whether an address has an account, sends the link from a worker, keeps the
  token in the URL fragment, and needs an authenticator or recovery code when the account has 2FA.
- **Sensitive changes** (2FA, email, password, deletion with 2FA, staff policy) need a fresh re-authentication.
- **Lockouts** count attempts before checking them, per account and IP for passwords and per member in
  PostgreSQL for 2FA codes. When Redis is unavailable new password sign-ins and codes are refused; existing
  sessions keep working.
- **Audit:** sign-in and security events are kept 180 days in `auth_events` (append-only; staff events are also in
  `audit_logs`). No secret, code or email address is stored in an event.
- **Break-glass:** a sole Super Admin who lost the device and the codes is reset from the server with
  `npm run admin:reset-mfa` (see `docs/runbooks/security-validation.md`).
