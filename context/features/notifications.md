---
last_updated: 2026-12-20
status: stable
---
## Purpose
Per-member notification inbox with localized templates, realtime delivery over Socket.io, email delivery for selected types, preference management and unread counts. Configured push and WhatsApp use FCM, APNs, and WhatsApp Cloud.

## User Flow
- Services call `notify(memberId, type, params, deepLink)` (`notification-types.ts`) inside their transaction/outbox; the `notify.dispatch` job stores a `Notification`, emits `notification.new` + `unread.count` to the member room, and fans out per-channel deliveries (`NotificationDelivery`) according to category, type flags (`push`, `whatsapp`, `email`, `mandatory`) and the member's preferences.
- Clients: inbox list (`GET /notifications`, cursor), unread badge (`/notifications/unread-count`), mark read (`POST /notifications/read`), preferences (`GET|PUT /me/notification-preferences`). Web: top-right `NotificationBell` popover across member, company, and admin shells (All/Unread filter tabs, per-item and bulk mark-as-read, inline pagination, refresh, and `#notification-preferences` settings shortcut; no standalone web notifications page); mobile: `src/app/notifications.tsx`.
- Types include application status (shortlisted, selected, declined, withdrawn, KYC required, applicants digest), negotiation, listing review outcomes, company/KYC/guardian verification, chat unlock/message, agreed terms, billing (payment, credits granted/refunded, invoice ready), account (warned, suspended, blocked, reactivated, deletion scheduled, export ready, adult handover), report resolved and admin SLA alerts.
- Deep links (`DEEP_LINKS.*`) route to the right screen on web and mobile.

## API Endpoints Touched
`GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read`, `GET|PUT /me/notification-preferences`; Socket.io events `notification.new`, `unread.count`.

## DB Models/Tables Touched
`Notification` (`dedupeKey` unique), `NotificationPreference` (member × channel × category), `NotificationDelivery`, `Device` (push tokens), `OutboxEvent`.

## Plan/Tier Gating Logic (if applicable)
None. Categories: APPLICATION_STATUS, MESSAGES, MATCHES, VERIFICATION, BILLING, MARKETING, ACCOUNT. `mandatory` types (e.g., account blocked/suspended, export ready) ignore opt-outs. Email delivery is flag-gated (`FEATURE_EMAIL_NOTIFICATIONS`).

## Related File Paths
- API: `nestjs-backend/src/modules/notifications/` (`notification-types.ts`, `notifications.service.ts`, `notifications.processor.ts`, `notifications.controller.ts`), `src/modules/email/email.service.tsx`, `src/shared/emails/`, `src/core/realtime/`, `src/integrations/{email-resend,push-fcm-apns,whatsapp-cloud,noop-channels}/`.
- Web: `src/components/common/notification-bell.tsx`, `src/services/notifications.ts`, `src/providers/realtime-provider.tsx`, `src/components/common/account-settings.tsx` (`#notification-preferences`).
- Mobile: `my-expo-app/app/notifications.tsx`, `src/app/settings/notifications.tsx`, `src/lib/push.ts`.

## Known Issues / Edge Cases
- Push and WhatsApp are off until their provider credentials are configured. Mobile push registration also requires `EXPO_PUBLIC_PUSH_ENABLED`.
- `notifications.retention` deletes old rows nightly; `applicants.digest` runs hourly.
- Titles/bodies render per the member's `locale`; `te`/`hi` catalogs fall back to English until translated.
- Dedupe by `dedupeKey` prevents double notifications on retries; keep job handlers idempotent.

## Figma gap implementation

FCM handles Android devices and APNs handles iOS devices. Provider-reported invalid tokens are cleared. The WhatsApp Cloud adapter sends approved templates in English, Telugu, or Hindi after both a category preference and active consent. Staff alerts are permission-scoped. The daily summary runs at 09:00 IST.

## Email templates, Welcome and unsubscribe (2026-11-29)

Emails are queued as `{ template, to, locale, props, secretsEnc? }` and rendered in the worker by the registry in `nestjs-backend/src/shared/emails/` ([ADR 0009](../../docs/adr/0009-email-templates.md)); the worker still accepts the old job shape for one release. Notification emails use `account_status` (category ACCOUNT, mandatory) or `notification` (with an unsubscribe link and the `List-Unsubscribe` one-click header). `kyc.approved` and `company.verified` send the Welcome email once instead. `account.export_ready` no longer emails (the export job sends its own mail with the link). Unsubscribe: `GET|POST /api/v1/email/unsubscribe?token=` (public, HMAC token), web page `src/app/(app)/auth/unsubscribe/page.tsx`. Encrypted chat messages notify with `chat.message_encrypted` (no preview). Push to mobile is skipped only while a mobile socket is connected. Preview locally: `npm run emails:render` (API).
