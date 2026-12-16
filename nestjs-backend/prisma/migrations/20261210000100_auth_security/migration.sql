
-- CreateEnum
CREATE TYPE "MfaMethod" AS ENUM ('EMAIL', 'TOTP');

-- AlterTable
ALTER TABLE "Member" ADD COLUMN     "auth_version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "mfa_failed_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mfa_lock_level" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mfa_locked_until" TIMESTAMPTZ(3),
ADD COLUMN     "mfa_method" "MfaMethod";

-- CreateTable
CREATE TABLE "mfa_recovery_codes" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_events" (
    "id" BIGSERIAL NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "member_id" UUID,
    "identifier_hash" VARCHAR(64),
    "role" VARCHAR(16),
    "client_kind" "ClientKind",
    "ip" VARCHAR(64),
    "user_agent" VARCHAR(512),
    "request_id" VARCHAR(64),
    "detail" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mfa_recovery_codes_code_hash_key" ON "mfa_recovery_codes"("code_hash");

-- CreateIndex
CREATE INDEX "mfa_recovery_codes_member_id_idx" ON "mfa_recovery_codes"("member_id");

-- CreateIndex
CREATE INDEX "auth_events_member_id_id_idx" ON "auth_events"("member_id", "id" DESC);

-- CreateIndex
CREATE INDEX "auth_events_type_id_idx" ON "auth_events"("type", "id" DESC);

-- CreateIndex
CREATE INDEX "auth_events_created_brin" ON "auth_events" USING BRIN ("created_at");

-- AddForeignKey
ALTER TABLE "mfa_recovery_codes" ADD CONSTRAINT "mfa_recovery_codes_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing authenticator accounts keep working: the method is derived for them.
UPDATE "Member" SET "mfa_method" = 'TOTP' WHERE "mfa_enabled_at" IS NOT NULL AND "mfa_totp_secret_enc" IS NOT NULL;

ALTER TABLE "Member" ADD CONSTRAINT "member_mfa_lock_check" CHECK ("mfa_failed_count" >= 0 AND "mfa_lock_level" BETWEEN 0 AND 3);

-- auth_events is append-only; only rows past the 180-day retention may be deleted.
CREATE OR REPLACE FUNCTION auth_events_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'auth_events is append-only';
  END IF;
  IF OLD.created_at > now() - interval '180 days' THEN
    RAISE EXCEPTION 'auth_events rows are kept for 180 days';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER auth_events_guard BEFORE UPDATE OR DELETE ON "auth_events"
  FOR EACH ROW EXECUTE FUNCTION auth_events_guard();
