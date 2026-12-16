-- Repairs databases where these objects are missing although earlier migrations
-- are recorded (QA 08-Dec-2026: B_021 Postgres 42P10, B_027/B_029 missing
-- outbox_events.attempts). Idempotent: a no-op on a correctly migrated database.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '15min';

ALTER TABLE "outbox_events"
  ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "last_error" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS credit_ledger_system_once ON credit_ledger (reason, ref_type, ref_id)
  WHERE reason IN ('SIGNUP_GRANT', 'PURCHASE', 'PLAN_GRANT', 'UNLOCK', 'NO_REPLY_REFUND', 'CHARGEBACK');
COMMIT;
