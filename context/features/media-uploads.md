---
last_updated: 2026-11-29
status: stable
---
## Purpose
All images, video and documents: policy-checked presigned uploads straight to object storage (Backblaze B2), background processing, and controlled viewing of private files.

## User Flow
1. Client asks `POST /media/uploads` with `kind`, `mime`, `sizeBytes`, fileName → API validates against the per-kind policy and returns a presigned PUT (≤ 8 MB, `MULTIPART_THRESHOLD`) or multipart info (8 MB parts; URLs valid 15 min; `POST /media/uploads/:id/parts` refreshes part URLs).
2. Client PUTs directly to storage (web: 3 parallel parts, 3 retries; web `lib/upload/uploader.ts`, mobile `src/upload/uploader.ts`), then `POST /media/uploads/:id/complete`.
3. Worker job `media.process` checks magic bytes, probes (sharp / ffprobe), strips EXIF, overlaps image processing with storage writes for the original and variants (widths 320/720/1280), sets `READY` (or `FAILED` + reason) and emits socket `media.status`. In development, the API can also start processing on upload confirmation or a status request from the owner.
4. Clients use the completion response and poll with backoff until `READY`, then attach the media id (profile photo, talent slot, listing ref, KYC, audition, logo, banner).
5. Public kinds return CDN URLs (`MEDIA_PUBLIC_BASE_URL`); private kinds are viewed through short-lived signed URLs (10 min; document review 60 s).

## API Endpoints Touched
`POST /media/uploads`, `POST /media/uploads/:id/parts`, `POST /media/uploads/:id/complete`, `GET /media/:id`, `GET /admin/media/:id/view`; `GET /public/app-config` exposes policy limits to clients.

## DB Models/Tables Touched
`MediaAsset`; referenced by `TalentProfile`, `TalentMedia`, `CompanyProfile.logoMediaId`, `ListingMedia`, `AuditionVideo`, `KycSubmission`, `CompanyVerification`, `Banner`, `Invoice.pdfMediaId`.

## Plan/Tier Gating Logic (if applicable)
None (free). Policy by kind (`media.policy.ts`): images ≤ 10 MB (jpeg/png/webp/heic); `SAMPLE_REEL` mp4/mov ≤ 100 MB / 90 s; `SHOWREEL` ≤ 200 MB / 300 s; `AUDITION` ≤ 150 MB / 180 s (private); `KYC_DOC`/`SELFIE`/`VERIFICATION_DOC` ≤ 10 MB in `PRIVATE_DOCS` (docs may also be PDF); `INVOICE_PDF`/`DATA_EXPORT` system-generated. Uploader class per kind (TALENT, COMPANY, STAFF, SYSTEM). Minors' public-kind media is forced to a private bucket.

## Related File Paths
- API: `nestjs-backend/src/modules/media/` (`media.controller.ts`, `media.service.ts`, `media.policy.ts`, `media.processor.ts`, `dto/`), `src/core/storage/`, `src/integrations/{storage-b2,storage-memory}/`.
- Web: `lib/upload/uploader.ts`, `components/ui/file-upload.tsx`, `components/ui/media-viewer.tsx`, `lib/media.ts`.
- Mobile: `my-expo-app/src/upload/` (`uploader.ts`, `pickers.ts`, `useUpload.ts`, `UploadSlot.tsx`).
- Runbook: `docs/runbooks/b2-setup.md`. Tests: `modules/media/media.service.test.ts` (new, untracked), `test/marketplace.e2e.test.ts`.

## Known Issues / Edge Cases
- Bucket CORS must allow `PUT` from site origins and expose `ETag`; the web CSP `connect-src` needs `NEXT_PUBLIC_UPLOAD_ORIGINS` and `NEXT_PUBLIC_MEDIA_URL`.
- Staging and production need a running worker to finish uploads. Development status requests can recover abandoned processing claims after 10 minutes.
- B2 connections time out after 5 seconds while connecting or 15 seconds of socket inactivity so stalled connections release processing capacity.
- `media.orphans` (03:00 IST) deletes never-completed uploads; `media.sanitize-legacy` re-processes old assets every 10 min.
- Mobile `uploader.ts` / `pickers.ts` normalize MIME aliases (`image/jpg` → `image/jpeg`) and sniff the leading magic bytes before calling `POST /media/uploads` (preventing `content_mismatch` when cropped/picked assets report a stale MIME), while `media.processor.ts` uses `sharp(..., { failOn: "truncated" })` so harmless camera/cropper EXIF/trailing-byte warnings do not fail valid images.
- No server-side video transcoding; only probing/validation.
- Never log or expose private object keys or signed URLs.

## Figma gap implementation

Active company members can reuse workspace-owned logo, listing reference, and business verification uploads when their role can perform the action. Representative and guardian identity media remain private.
