-- Creator sample reels can be shared as links (mobile Figma) instead of uploads.
ALTER TABLE "talent_creator_details"
  ADD COLUMN "sample_reel_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "talent_creator_details"
  ADD CONSTRAINT "talent_creator_details_sample_reel_urls_max"
  CHECK (cardinality("sample_reel_urls") <= 2);
