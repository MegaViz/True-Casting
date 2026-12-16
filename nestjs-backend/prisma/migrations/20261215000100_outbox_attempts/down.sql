-- Only for reversing this migration on a disposable database.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "outbox_events" DROP COLUMN "last_error", DROP COLUMN "attempts";
COMMIT;
