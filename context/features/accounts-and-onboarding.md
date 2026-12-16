---
last_updated: 2026-12-14
status: stable
---
## Purpose
Own-account endpoints and the resumable onboarding state machine for talent and companies: profile read/update, device registration (push tokens), consents, data export and account deletion.

## User Flow
1. After first OTP verify (mobile) or before entering access details (web), the member picks one of two roles (`accountType`: `TALENT` — merged Influencer or casting talent — or `COMPANY` — Company or agency). `Member.onboardingStep` starts at `ROLE`.
2. Talent steps: `BASIC_DETAILS → CATEGORIES → INTERESTS → CREATOR → CASTING → RATES → KYC → DONE`. Company steps: `COMPANY_PROFILE → WORK_EMAIL → VERIFICATION → DONE` (plus optional `Your work` and `Preferences` steps between company profile and business verification on both web and mobile; work-email confirmation, designation and GSTIN are optional by an approved relaxation; the business-proof upload is required). Each step is its own idempotent `PUT`; `GET /me/onboarding` tells clients where to resume.
3. Every talent and company account is approved by hand in the admin panel after document review. Until approval members can browse, but applying, publishing listings and unlocking chats are refused (`KYC_NOT_APPROVED`, `COMPANY_NOT_VERIFIED`, `ONBOARDING_INCOMPLETE`). Web shows `ApprovalNotice`; mobile shows `ApprovalCard`.
4. Settings: name (`firstName`/`lastName`, pre-filled from `displayName` or company `representativeName` when blank), language (`en|te|hi`), devices, consents, notification preferences ([notifications](notifications.md)), data export, delete account. Deletion is requested with re-confirmation (SMS code, password or Google; with two-factor on `deletionFactor` is `REAUTH`: the client re-authenticates first and sends no factor), starts a 7-day grace (`DELETION_GRACE_DAYS`, `AccountDeletionRequest.scheduledFor`; sessions are revoked, status `PENDING_DELETION`), can be cancelled, then executed by the `deletion.execute` schedule; `PENDING_DELETION` accounts see a "deletion scheduled" screen on mobile.

## API Endpoints Touched
`GET|PATCH /me`, `GET /me/onboarding`, `PUT|DELETE /me/devices/:deviceId`, `POST|GET /me/consents`, `POST /me/export`, `POST|DELETE /me/deletion`. See [api-routes.md](../api-routes.md).

## DB Models/Tables Touched
`Member` (`accountType`, `onboardingStep`, `locale`, `status`), `Device`, `MemberConsent`, `AccountDeletionRequest`, `OutboxEvent`, `MediaAsset` (kind `DATA_EXPORT`). Provisioning creates the `TalentProfile` or `CompanyProfile` (+ `Wallet` for companies).

## Plan/Tier Gating Logic (if applicable)
None. `@RequireOnboarded()` guards actions that need a finished profile (e.g. applying). Suspended members may only use `@AllowSuspended()` routes (all `/me/*` routes here are allowed).

## Related File Paths
- API: `nestjs-backend/src/modules/accounts/` (`accounts.controller.ts`, `accounts.service.ts`, `consents.service.ts`, `provisioning.service.ts`, `lifecycle.processor.ts`), `src/modules/talent/talent.onboarding.ts`, `src/modules/company/company.onboarding.ts`, `src/modules/members/member-state.service.ts`, `src/modules/auth/deletion.controller.ts`.
- Web: `app/(app)/(talent)/home/onboarding/page.tsx`, `app/(app)/(company)/company/onboarding/**`, `app/(app)/auth/signup/page.tsx`, `components/talent/setup-steps.tsx`, `components/company/company-setup-steps.tsx`, `components/shared/{account-settings,account-screens,approval-notice}.tsx`, `lib/api/account.ts`.
- Mobile: `my-expo-app/app/onboarding/{talent,company}/`, `app/settings/`, `app/(system)/deletion-scheduled.tsx`, `src/features/onboarding/`, `src/api/account.ts`.
- Tests: `nestjs-backend/test/profiles.e2e.test.ts`.

## Known Issues / Edge Cases
- Role choice is immutable after first set (admin only).
- Figma is the scope reference for onboarding screens; do not add extra steps (no language chooser, consent screen or work-email code step in mobile onboarding).
- Minors: talent profile marked `isMinor` follows the guardian path ([verification-and-kyc](verification-and-kyc.md)); a nightly `minors.birthday` job handles age-ups.
- `te` and `hi` backend message catalogs fall back to English until translations arrive.

## Figma gap implementation

`GET /me` includes `deletionFactor`, `companyRole`, and `companySeatLocked`. Team invite acceptance records terms and privacy consent and sets company onboarding to `DONE`. A locked seat keeps access to support and account controls. WhatsApp preferences require a versioned, revocable `WHATSAPP_OPT_IN` grant and a phone number.

## December 12 retest

Company signup passes optional `name` and `workEmail` directly on `POST /auth/otp/verify` and `POST /auth/google` so `Member` and `CompanyProfile` (`representativeName`, `workEmail`, `workEmailIsFreemail`) persist server-side at provisioning time (also seeding `TalentProfile.displayName` when provided). Both talent (`/home/onboarding`) and company (`/auth/signup` wizard & `/company/onboarding`) expose an always-enabled **Save & finish later** action on every step that flushes valid current-step inputs (including typed manual social rows on `CreatorStep`) without trapping incomplete steps and lets members browse limited workspace/opportunities views without redirecting back to onboarding. `CreatorStep` also auto-saves filled manual social inputs on `Continue`, and casting/KYC/verification uploads include `Remove`/`Change` controls.
