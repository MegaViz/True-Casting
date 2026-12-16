-- Saved opportunities, talent profile views, passport KYC, application availability dates, and casting base city.

ALTER TYPE "KycDocType" ADD VALUE 'PASSPORT';

ALTER TABLE "talent_casting_details"
  ADD COLUMN "base_city_id" INTEGER;

ALTER TABLE "applications"
  ADD COLUMN "available_from" DATE,
  ADD COLUMN "available_to" DATE;

CREATE TABLE "profile_view_days" (
  "talent_id" UUID NOT NULL,
  "day" DATE NOT NULL,
  "views" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "profile_view_days_pkey" PRIMARY KEY ("talent_id", "day")
);

ALTER TABLE "profile_view_days"
  ADD CONSTRAINT "profile_view_days_talent_id_fkey"
  FOREIGN KEY ("talent_id") REFERENCES "talent_profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "saved_listings" (
  "talent_id" UUID NOT NULL,
  "listing_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "saved_listings_pkey" PRIMARY KEY ("talent_id", "listing_id")
);

CREATE INDEX "saved_listings_talent_id_created_at_idx"
  ON "saved_listings" ("talent_id", "created_at" DESC);

ALTER TABLE "saved_listings"
  ADD CONSTRAINT "saved_listings_talent_id_fkey"
  FOREIGN KEY ("talent_id") REFERENCES "talent_profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "saved_listings"
  ADD CONSTRAINT "saved_listings_listing_id_fkey"
  FOREIGN KEY ("listing_id") REFERENCES "listings" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
