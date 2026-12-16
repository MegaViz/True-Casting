# 0005 Phone OTP sign-in and mobile sessions

Status: Accepted (27 Nov 2026)

## Context
Talents and most companies sign in on the mobile app with an Indian phone number. The existing
email + password layer (refresh rotation, reuse detection, lockout, anti-enumeration) must stay.

## Decision
- Phone OTP is added beside email + password. Codes are HMAC-peppered in Redis, 5 attempts, a resend
  cooldown, and identical responses for new and existing numbers. A first sign-in must choose the
  account type and accept the current consents; the code is checked before those requirements, so a
  missing field never burns it.
- The SMS provider is an adapter. Production refuses the console adapter while phone login is on, so
  phone login stays behind a feature flag until a provider contract exists.
- Mobile clients send `X-Client: mobile` and receive the refresh token in the body (60 days); web
  keeps the HttpOnly cookie (now `Path=/api`). The origin check applies only to cookie-bearing
  requests, because a request without cookies cannot be a CSRF vector.
- Staff use TOTP MFA (recovery codes, email fallback), shorter tokens and an idle timeout.

## Consequences
The same session store, rotation and revocation serve both clients. Storing the mobile refresh token
in secure storage is the app's responsibility.
