---
last_updated: 2026-12-20
status: stable
---
## Purpose
Manual trust checks before marketplace actions are allowed: talent KYC (Aadhaar or PAN + selfie, stored masked), guardian consent for minors, and company business-proof verification. All decisions are made by staff in the admin panel (`KYC_PROVIDER=manual`).

## User Flow
- **Adult talent:** onboarding `KYC` step → pick Aadhaar or PAN, enter the number (only `idLast4` and an HMAC `idHash` are kept), upload document images and a selfie → `POST /kyc/submissions` → staff approve/reject → `kycStatus` APPROVED/REJECTED; rejected users resubmit.
- **Minor talent:** guardian KYC + child KYC + relationship proof + consent text version → `POST /guardian-consent` → profile stays `HIDDEN_PENDING_CONSENT` until staff approve. At 18 the talent calls `POST /talent/me/adult-handover` and completes their own KYC.
- **Company:** onboarding 4-step wizard (`company`, `work`, `preferences`, `verification`) uploads one business proof (GSTIN optional) on `VERIFICATION` → `POST /company/me/verification` → `UNDER_REVIEW` → staff approve (ensures wallet exists, grants signup credits once, and flips the badge to VERIFIED) or reject with a reason. `companyStatus` exposes rejection reasons only when the current status is `REJECTED`; the proof step shows "Status: Not submitted" when there is no submission and the submitted/reviewed dates under a rejection.
- **Admin:** `/admin/verifications` queue by type (company, talent KYC, guardian) → detail with short-lived private document view (`/admin/media/:id/view`) → approve/reject (audited, notifies the member).
- Until approved, members can browse but cannot apply, publish listings, or unlock chats.

## API Endpoints Touched
`POST|GET /company/me/verification`, `POST /kyc/submissions`, `GET /kyc/submissions/mine`, `POST /guardian-consent`, `POST /talent/me/adult-handover`, `GET /admin/verifications/:type`, `GET /admin/verifications/:type/:id`, `POST /admin/verifications/:type/:id/approve|reject`, `GET /admin/media/:id/view`.

## DB Models/Tables Touched
`KycSubmission`, `GuardianConsent`, `CompanyVerification`, `CompanyProfile.verificationStatus`, `TalentProfile` (`kycStatus`, `isMinor`, `visibility`), `MediaAsset` (KYC_DOC, SELFIE, VERIFICATION_DOC in `PRIVATE_DOCS`), `CreditLedger` (SIGNUP_GRANT), `AuditLog`, `DisclosureText`, `MemberConsent` (GUARDIAN_CONSENT).

## Plan/Tier Gating Logic (if applicable)
Not plan-gated. Verification gates behavior: Listings can only be submitted (and Casting drafts created) by `VERIFIED` companies; applying requires the talent's KYC to be APPROVED (`KYC_NOT_APPROVED`) and selecting talent for paid work re-checks it (`KYC_REQUIRED`); minors may apply only to child roles and are searchable only by verified companies.

## Related File Paths
- API: `nestjs-backend/src/modules/verification/` (`verification.service.ts`, `verification.controller.ts`, `verification.admin.controller.ts`, `verification.processor.ts`, `dto/`), `src/integrations/{kyc-manual,identity-local}/`, `src/core/adapters/adapters.ts`.
- Web: `src/app/(app)/(company)/company/onboarding/verification/page.tsx`, `src/app/(app)/(admin)/admin/verifications/**`, `src/lib/validation/identity.ts`, `src/services/admin.ts`, `src/services/company.ts`.
- Mobile: `my-expo-app/app/onboarding/talent/kyc.tsx`, `src/app/onboarding/company/verification.tsx`, `src/features/onboarding/KycForm.tsx`.
- Runbook: `docs/runbooks/data-retention.md`.

## Known Issues / Edge Cases
- Documents are purged 30 days after a decision (`DOCUMENT_RETENTION_DAYS`, schedule `kyc.retention`); do not rely on them afterward.
- A verification SLA alert job (`verification.sla`, every 30 min) flags old queue items (`slaAlertedAt`).
- No automated KYC/face-match or GST lookup yet; provider adapters are interfaces only.
- Approval transitions are conditional updates (`UNDER_REVIEW → VERIFIED`); double approval returns `INVALID_TRANSITION` or is a no-op.
- Approval grants sign-up credits via `ON CONFLICT` on the partial index `credit_ledger_system_once`; a database without it fails with 42P10 (QA B_021). `npm run start:prod` now runs `prisma migrate deploy`, so the repair migration reaches production.
- Admin approval/rejection confirmation (`ConfirmDialog` in `src/app/(app)/(admin)/admin/verifications/[type]/[id]/page.tsx`) renders its confirmation summary as clean typographic copy without a nested card box and keeps the dialog open on API failure.
- Admin queue tabs (`/admin/verifications`) hide kept-previous rows from another tab while the new tab loads; rendering them with the wrong columns crashed the page (QA B_035).

## Figma gap implementation

Child KYC accepts birth certificates and school IDs without a stored identification number. The guardian and child reviews still gate the profile. Company owners can submit optional representative ID verification. Staff queue and detail responses include document metadata and signed consent when available. The company business-proof step on mobile and web has an optional GSTIN field (Figma `business-verification`), prefilled from the last submission, checked client-side (`src/lib/validation/identity.ts`, mirrored in `my-expo-app/src/lib/gstin.ts`) and validated again by the API.
