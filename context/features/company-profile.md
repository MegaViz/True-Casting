---
last_updated: 2026-12-09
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

The profile now accepts an HTTP(S) website or a plain `@handle`, and company types come from the four-entry catalog. Company owners manage verification, GST, billing, and invitations. See [company teams](company-teams.md).

## Public handles

Public profile URLs (`/@handle`, `/c/handle`), the handle editor and old-handle redirects are described in [public profiles](public-profiles.md).
