---
last_updated: 2026-12-30
status: stable
---
## Purpose
Company identity used on listings, applicants, chat headers and invoices: company details, representative, work email, category/city, website, logo, about, GSTIN and billing address. Creating the profile also bootstraps the credit wallet.

## User Flow
Company onboarding (web `/company/onboarding`, mobile `onboarding/company/profile`): company details → (optional) work-email code confirmation → business-proof upload ([verification-and-kyc](verification-and-kyc.md)). Settings later edit the profile (`CompanyProfileForm`). Saving company profile (`PUT /company/me`) backfills `Member.firstName`/`lastName` from `representativeName` when blank, and `AccountSection` falls back to `representativeName` on the Account tab. A verified badge (`verificationStatus=VERIFIED`) shows on listings and chat. Free-mail work emails are flagged (`workEmailIsFreemail`) for admin attention, not blocked.

## API Endpoints Touched
`GET|PUT /company/me`, `POST /company/me/work-email/send-code`, `POST /company/me/work-email/verify`. See [api-routes.md](../api-routes.md).

## DB Models/Tables Touched
`CompanyProfile`, `Wallet` (created with the profile), `CreditLedger` (`SIGNUP_GRANT` is written once, when an admin approves the business verification; stamped in `signupCreditsGrantedAt`), `MediaAsset` (LOGO), `Category` (kind COMPANY), `City`.

## Plan/Tier Gating Logic (if applicable)
An unverified company can draft Brand Collabs, but creating a Casting draft and submitting **any** listing for review need `verificationStatus=VERIFIED` (`COMPANY_NOT_VERIFIED`, `listings.service.ts` `create`/`submit`). Signup free credits come from `pricing_settings.signup_free_credits`. See [credits-and-billing](credits-and-billing.md).

## Related File Paths
- API: `nestjs-backend/src/modules/company/` (`company.controller.ts`, `company.service.ts`, `company.onboarding.ts`, `dto/`), `src/modules/accounts/provisioning.service.ts`.
- Web: `components/company/{company-profile-form,company-setup-steps,billing-details}.tsx`, `app/(app)/(company)/company/{onboarding,settings}/`, `lib/api/company.ts`.
- Mobile: `my-expo-app/app/onboarding/company/`, `app/company/(tabs)/profile.tsx`, `src/api/company.ts`.
- Tests: `nestjs-backend/test/profiles.e2e.test.ts`.

## Known Issues / Edge Cases
- Designation, GSTIN and work-email confirmation were made optional (user-approved); do not re-require them.
- Profile writes use optimistic `version`.
- Billing state vs the seller state (`SELLER_STATE_CODE`, default 36) decides the invoice GST split: same state → CGST + SGST, otherwise IGST (`modules/billing/gst.ts`).

## Figma gap implementation

The profile accepts an HTTP(S) website or a plain `@handle`, and company types come from the four-entry catalog. Public URLs (`/@handle`, `/c/handle`), handle editor and old-handle redirects live in [public profiles](public-profiles.md).

## Company teams

Multiple people can hold separate accounts in one company workspace with shared records and wallet (`docs/adr/0007-company-teams.md`).
- **Flow:** Owner invites teammates by email (7-day expiry, revocable) and removes teammates from Team settings. Recipients verify a new phone and accept terms on web (`/auth/company/accept`). Active members post, review applications, shortlist, invite talent, unlock chats and chat; owners manage profile, verification, GST, billing and team. Seat-locked teammates keep support and session access.
- **API:** `GET /company/team`, `GET /company/activity`, `POST /company/team/invites`, `DELETE /company/team/invites/:id`, `DELETE /company/team/:memberId`, `GET /auth/company-invites/:token`, `POST /auth/company-invites/accept`.
- **Models:** `CompanyMember`, `CompanyInvite`, `Member`, `RefreshToken`, `ChatThread`, `ChatReadState`, `ApplicationEvent`, `Listing`, `AuditLog`, `OutboxEvent`.
- **Gating & edge cases:** Pay-as-you-go includes the owner seat; active members + open invites consume plan seats under a company row lock. Downgrades seat-lock newer members first; restored seats unlock oldest first. Owner account status gates teammates. Removal keeps company threads and unlock actor history. Ownership transfer is out of scope; acceptance depends on production SMS delivery.
- **Paths:** `nestjs-backend/src/modules/company/company-team.*`, `company-directory.service.ts`, `nestjs-backend/src/modules/auth/company-invites.controller.ts`, `src/app/(app)/(company)/company/settings/team/`, `my-expo-app/src/app/company/team.tsx`.
