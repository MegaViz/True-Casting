-- M2.2 expand-only: phone identity, account type and status on Member; client
-- fields on sessions. Old code keeps working (isActive is maintained by trigger).
SET lock_timeout = '5s';

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('TALENT', 'COMPANY');

-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'BLOCKED', 'PENDING_DELETION', 'DELETED');

-- CreateEnum
CREATE TYPE "OnboardingStep" AS ENUM ('ROLE', 'BASIC_DETAILS', 'CATEGORIES', 'INTERESTS', 'CREATOR', 'CASTING', 'RATES', 'KYC', 'COMPANY_PROFILE', 'WORK_EMAIL', 'VERIFICATION', 'DONE');

-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('en', 'te', 'hi');

-- CreateEnum
CREATE TYPE "ClientKind" AS ENUM ('WEB', 'MOBILE', 'ADMIN');

-- AlterTable
ALTER TABLE "Member" ADD COLUMN     "account_type" "AccountType",
ADD COLUMN     "deleted_at" TIMESTAMPTZ(3),
ADD COLUMN     "last_seen_at" TIMESTAMPTZ(3),
ADD COLUMN     "locale" "Locale" NOT NULL DEFAULT 'en',
ADD COLUMN     "mfa_enabled_at" TIMESTAMPTZ(3),
ADD COLUMN     "mfa_last_time_step" INTEGER,
ADD COLUMN     "mfa_recovery_hashes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "mfa_totp_secret_enc" TEXT,
ADD COLUMN     "onboarding_step" "OnboardingStep" NOT NULL DEFAULT 'ROLE',
ADD COLUMN     "phone_e164" VARCHAR(16),
ADD COLUMN     "phone_verified_at" TIMESTAMPTZ(3),
ADD COLUMN     "status" "MemberStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "status_changed_at" TIMESTAMPTZ(3),
ADD COLUMN     "status_changed_by" UUID,
ADD COLUMN     "status_reason" TEXT,
ADD COLUMN     "suspended_until" TIMESTAMPTZ(3),
ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "email" SET DATA TYPE CITEXT,
ALTER COLUMN "passwordHash" DROP NOT NULL;

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "app_version" VARCHAR(32),
ADD COLUMN     "client_kind" "ClientKind" NOT NULL DEFAULT 'WEB',
ADD COLUMN     "device_id" VARCHAR(64),
ADD COLUMN     "last_used_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE UNIQUE INDEX "Member_phone_e164_key" ON "Member"("phone_e164");

-- CreateIndex
CREATE INDEX "members_account_type_status_idx" ON "Member"("account_type", "status");

-- Usernames are stored lower-case so lookups can use the plain unique index (G18).
UPDATE "Member" SET "username" = lower("username") WHERE "username" <> lower("username");

-- G30: keep the legacy isActive flag in sync with status during the transition.
CREATE OR REPLACE FUNCTION member_sync_is_active() RETURNS trigger AS $$
BEGIN
  NEW."isActive" := (NEW."status" = 'ACTIVE');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER member_sync_is_active_trg
  BEFORE INSERT OR UPDATE OF "status" ON "Member"
  FOR EACH ROW EXECUTE FUNCTION member_sync_is_active();

-- Staff have no account type; marketplace members must have one.
ALTER TABLE "Member"
  ADD CONSTRAINT members_role_account_type_chk
  CHECK (("role" = 'member') = ("account_type" IS NOT NULL)) NOT VALID;

CREATE INDEX members_staff_role_idx ON "Member" ("role") WHERE "role" <> 'member';
CREATE INDEX sessions_active_member_idx ON "sessions" ("memberId") WHERE "revokedAt" IS NULL;
