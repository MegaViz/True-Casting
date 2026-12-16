CREATE TABLE "talent_links" (
  "id" UUID NOT NULL,
  "talent_id" UUID NOT NULL,
  "kind" "TalentLinkKind" NOT NULL,
  "label" VARCHAR(80) NOT NULL,
  "url" VARCHAR(500) NOT NULL,
  "position" SMALLINT NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "talent_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "talent_links_https_chk" CHECK ("url" ~* '^https://')
);
CREATE UNIQUE INDEX "talent_links_talent_id_kind_url_key" ON "talent_links" ("talent_id", "kind", "url");
ALTER TABLE "talent_links" ADD CONSTRAINT "talent_links_talent_id_fkey"
  FOREIGN KEY ("talent_id") REFERENCES "talent_profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "talent_profiles" ADD COLUMN "open_to_opportunities" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "talent_casting_details" ADD COLUMN "showreel_url" VARCHAR(500);
ALTER TABLE "talent_creator_details" ADD COLUMN "sample_reel_titles" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "kyc_submissions" ALTER COLUMN "id_last4" DROP NOT NULL;

INSERT INTO "interests" ("code", "labels", "sort", "active") VALUES
  ('PAID_COLLABS', '{"en":"Paid Brand Collabs"}', -8, true),
  ('BARTER_DEALS', '{"en":"Barter Deals"}', -7, true),
  ('FEATURE_FILMS', '{"en":"Feature Films"}', -6, true),
  ('WEB_SERIES_OTT', '{"en":"Web Series / OTT"}', -5, true),
  ('AD_COMMERCIALS', '{"en":"Ad Commercials"}', -4, true),
  ('MODELING', '{"en":"Modeling"}', -3, true),
  ('VOICE_OVER', '{"en":"Voice-Over"}', -2, true),
  ('TECHNICAL_CREW', '{"en":"Technical Crew"}', -1, true)
ON CONFLICT ("code") DO NOTHING;

UPDATE "categories" SET "labels" = jsonb_set("labels", '{en}', '"Brand"') WHERE "code" = 'D2C_BRAND';
UPDATE "categories" SET "labels" = jsonb_set("labels", '{en}', '"Agency"') WHERE "code" = 'AD_AGENCY';
UPDATE "categories" SET "labels" = jsonb_set("labels", '{en}', '"Casting director"') WHERE "code" = 'CASTING_AGENCY';
UPDATE "categories" SET "active" = false WHERE "code" = 'OTT_TEAM';
