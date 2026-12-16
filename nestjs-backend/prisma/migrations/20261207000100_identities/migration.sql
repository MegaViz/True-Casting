CREATE TYPE "IdentityProvider" AS ENUM ('GOOGLE');
CREATE TABLE "member_identities" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "provider" "IdentityProvider" NOT NULL,
  "subject" VARCHAR(255) NOT NULL,
  "email" CITEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_used_at" TIMESTAMPTZ(3),
  CONSTRAINT "member_identities_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "member_identities_provider_subject_key" ON "member_identities" ("provider", "subject");
CREATE UNIQUE INDEX "member_identities_member_id_provider_key" ON "member_identities" ("member_id", "provider");
ALTER TABLE "member_identities" ADD CONSTRAINT "member_identities_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
