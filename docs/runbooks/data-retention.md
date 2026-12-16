# Data retention and deletion

Retention runs as worker schedules (`nestjs-backend/src/core/queue/queues.ts`, IST cron). All jobs are
idempotent and process in batches, so a missed run catches up on the next one.

| Data | Kept for | Job (schedule) |
| --- | --- | --- |
| KYC and company-verification documents (Aadhaar/PAN images, selfies, GST certificates) | 30 days after the decision; only the outcome, masked number and number hash remain | `kyc.retention` (03:15 daily) |
| Uploads never completed (`PENDING_UPLOAD`) | 48 hours | `media.orphans` (03:00 daily) |
| Notification deliveries (push/email/WhatsApp attempts) | 30 days | `notifications.retention` (02:30 daily) |
| Notifications | 90 days | `notifications.retention` |
| Daily activity (member, day, client) | 400 days; deleted with the account | `outbox.cleanup` (02:45 daily) |
| Grouped server errors (no personal data) | 90 days after they were last seen | `outbox.cleanup` |
| Published outbox events | 7 days | `outbox.cleanup` (02:45 daily) |
| Expired idempotency keys | removed daily | `idempotency.cleanup` (05:00 daily) |
| Expired or revoked sessions, used auth tokens | 1 day after expiry or revocation | `auth.purge` (hourly) |
| Sign-in and security events (`auth_events`: sign-ins, failures, 2FA and password changes; never codes or email addresses) | 180 days; append-only, a trigger refuses early deletes | `auth.purge` (hourly) |
| Orders, payments, invoices, credit notes, credit ledger, audit logs | Not deleted (tax and legal retention); audit logs are append-only by trigger | none |

## Account deletion

1. `POST /api/v1/me/deletion` re-confirms the member (SMS code, password or Google; with two-factor on, a fresh `/auth/reauth` and no factor in the body) and schedules deletion
   after a **7-day grace period**; sessions are revoked. `DELETE /api/v1/me/deletion` cancels it.
2. `deletion.execute` (hourly) anonymises members past the grace period in one transaction: names,
   phone, email, talent and company profile fields, social accounts and chat originals are cleared,
   owned media is purged from storage, and the member status becomes `DELETED`.
3. Billing and ledger rows keep their foreign keys (pointing at the anonymised member) so invoices
   stay valid. Audit rows are never changed. Recovery codes, reset and verification tokens are deleted, and 2FA is cleared.

## Data export

`POST /api/v1/me/export` builds a JSON export plus media links in the worker and emails a 7-day
download link.

## Changing a period

Periods are constants next to each job (`DOCUMENT_RETENTION_DAYS`, `DELETION_GRACE_DAYS`, ...).
Shortening one is safe; lengthening one after rows were purged cannot restore them. Update this page
and the privacy policy together.
