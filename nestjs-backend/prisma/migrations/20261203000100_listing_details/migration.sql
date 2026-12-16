CREATE TYPE "ProjectType" AS ENUM ('FEATURE_FILM', 'WEB_SERIES', 'AD_TVC', 'MUSIC_VIDEO');
ALTER TABLE "listings" ADD COLUMN "project_type" "ProjectType";
ALTER TABLE "listings" ADD COLUMN "follower_max" BIGINT;
ALTER TABLE "listings" ADD COLUMN "ad_disclosure_text" VARCHAR(500);
ALTER TABLE "listings" ADD CONSTRAINT "listings_follower_range_chk"
  CHECK ("follower_min" IS NULL OR "follower_max" IS NULL OR "follower_min" <= "follower_max");
ALTER TABLE "applications" ADD COLUMN "reviewed_at" TIMESTAMPTZ(3);
CREATE TABLE "listing_view_days" (
  "listing_id" UUID NOT NULL,
  "day" DATE NOT NULL,
  "views" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "listing_view_days_pkey" PRIMARY KEY ("listing_id", "day")
);
ALTER TABLE "listing_view_days" ADD CONSTRAINT "listing_view_days_listing_id_fkey"
  FOREIGN KEY ("listing_id") REFERENCES "listings" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
