-- M2.2 backfill + validate. Legacy email/password `member` rows came from the
-- web sign-up, which in True Casting is company web access, so they become
-- COMPANY accounts. Staff rows keep a NULL account type.
SET lock_timeout = '5s';

UPDATE "Member"
   SET "account_type" = 'COMPANY',
       "onboarding_step" = 'COMPANY_PROFILE'
 WHERE "role" = 'member' AND "account_type" IS NULL;

UPDATE "Member" SET "account_type" = NULL WHERE "role" <> 'member' AND "account_type" IS NOT NULL;

ALTER TABLE "Member" VALIDATE CONSTRAINT members_role_account_type_chk;
