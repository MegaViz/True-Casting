---
last_updated: 2026-12-20
status: stable
---
## Purpose
Talent applies to a live listing (one tap, profile auto-attached), companies run the pipeline, and either side keeps a transparent timeline. Includes quote/pitch, rate negotiation and audition video for roles that require one.

## User Flow
1. **Apply** (`POST /applications`, TALENT): listing id, optional role (required for CASTING, forbidden for COLLAB), optional quote and pitch, required disclosure acknowledgements (ASCI ad for collabs, scene disclosure and guardian notice where applicable), audition media id if the role requires it. A `profileSnapshot` of key profile fields is stored.
2. **Pipeline:** `APPLIED → SHORTLISTED → SELECTED`, or `DECLINED` (company) / `WITHDRAWN` (talent). Every change writes an `application_events` row and notifies the other side. Company can `decline-remaining` in bulk (job `applications.decline-remaining`) and `complete` a selected application.
3. **Negotiation:** talent proposes a preferred amount + reason (`POST /applications/:id/negotiations`, one pending at a time); company accepts (sets `agreedPaise`) or declines.
4. **Audition:** talent uploads a video ([media-uploads](media-uploads.md)) before applying; company fetches it via `GET /applications/:id/audition` (first view recorded).
5. **Selection** reveals contacts in the chat thread ([chat](chat.md)): `revealContacts` runs when the talent is SELECTED.
6. Both sides read `GET /applications/:id` and `/timeline`; talents list their own with `/applications/mine`; companies list a listing's applicants with `/listings/:id/applicants`.

## API Endpoints Touched
`POST /applications`, `GET /applications/mine`, `GET /applications/:id`, `GET /applications/:id/timeline`, `POST /applications/:id/{withdraw,shortlist,decline,select,complete}`, `POST /applications/:id/negotiations`, `GET /applications/:id/audition`, `POST /negotiations/:id/{accept,decline}`, `GET /listings/:id/applicants`, `POST /listings/:id/applicants/decline-remaining`.

## DB Models/Tables Touched
`Application`, `ApplicationEvent`, `Negotiation`, `AuditionVideo`, `Listing`, `ListingRole`, `TalentProfile`, `MediaAsset`, `ChatThread` (contact reveal), `Notification`, `OutboxEvent`.

## Plan/Tier Gating Logic (if applicable)
Free for talent. Eligibility checks in order (`applications.service.ts` `assertCanApply`): profile exists; talent KYC `APPROVED` (`KYC_NOT_APPROVED`); profile `VISIBLE` (minors without guardian consent → `GUARDIAN_CONSENT_REQUIRED`); listing `LIVE` and accepting, `applyBy` not past in IST (`APPLICATIONS_CLOSED`); no block either way; role presence rules; `roleFits` (minors only on child roles, adults never); audition present when required; disclosures. Selecting a talent for **paid** work re-checks KYC (`KYC_REQUIRED`). Apply is gated by `@RequireOnboarded()`. No credits are spent on applications.

## Related File Paths
- API: `nestjs-backend/src/modules/applications/` (`applications.controller.ts`, `applications.service.ts`, `applications.transitions.ts`, `applications.processor.ts`, `dto/`).
- Web: `src/app/(app)/(talent)/member/{applications,listing}/**`, `src/app/(app)/(company)/company/{applications,listings/[id]/applicants}/**`, `src/services/applications.ts`.
- Mobile: `my-expo-app/app/apply/[listingId].tsx`, `src/app/application/[id].tsx`, `src/app/(talent)/applications.tsx`, `src/app/company/application/[id].tsx`, `src/features/applications/` (`AuditionSteps.tsx`, `Timeline.tsx`).
- Tests: `nestjs-backend/test/marketplace.e2e.test.ts`, `src/modules/domain-rules.test.ts`.

## Known Issues / Edge Cases
- State machine is pure (`applications.transitions.ts`): shortlist from APPLIED; decline/select from APPLIED|SHORTLISTED; withdraw from APPLIED|SHORTLISTED. Anything else → `INVALID_TRANSITION`. Each transition is a conditional update.
- Pitch/notes pass through the contact masker before storage/exposure.
- Profile changes after applying do not alter the snapshot.
- Negotiation: at most one PENDING per application (partial unique index).

## Figma gap implementation

Companies can filter applicants by verification, city, language, followers, age, gender, and rates. The applicant list exposes reviewed counts without adding a new pipeline status. Application and negotiation updates notify eligible active teammates. Companies can invite talent to live listings. The invitation acceptance claims the invitation and opens a funded conversation in one transaction.

## December 12 retest

Talent decline requires explicit confirmation naming the listing (web `ConfirmDialog` in `src/app/(app)/(talent)/home/applications/components/invitations-section.tsx` and mobile `Alert.alert` in `my-expo-app/src/features/talent/Invitations.tsx`). Cancel leaves the invitation pending; if declining fails on web, `ConfirmDialog` remains open showing the error inside the dialog. Confirm calls the existing decline endpoint.
