CREATE TABLE "promotion_products" (
  "code" VARCHAR(32) NOT NULL,
  "kind" "PromotionKind" NOT NULL,
  "labels" JSONB NOT NULL,
  "days" INTEGER NOT NULL,
  "price_paise" BIGINT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sort" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "promotion_products_pkey" PRIMARY KEY ("code"),
  CONSTRAINT "promotion_products_labels_chk" CHECK ("labels" ? 'en'),
  CONSTRAINT "promotion_products_days_chk" CHECK ("days" BETWEEN 1 AND 90),
  CONSTRAINT "promotion_products_price_chk" CHECK ("price_paise" >= 0)
);
INSERT INTO "promotion_products" ("code", "kind", "labels", "days", "price_paise", "sort") VALUES
  ('FEATURED_7D', 'FEATURED', '{"en":"Featured for 7 days"}', 7, 149900, 0),
  ('TOP_SEARCH_3D', 'BOOST', '{"en":"Top of search for 3 days"}', 3, 79900, 1);

ALTER TABLE "listings" ADD COLUMN "boosted_until" TIMESTAMPTZ(3);
ALTER TABLE "listings" ADD COLUMN "promotion_choice" VARCHAR(32);
ALTER TABLE "listings" ADD CONSTRAINT "listings_promotion_choice_fkey"
  FOREIGN KEY ("promotion_choice") REFERENCES "promotion_products" ("code") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "credit_packs" ADD COLUMN "is_popular" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "plans" ADD COLUMN "provider_plan_amount_paise" BIGINT;
ALTER TABLE "talent_creator_details" ADD COLUMN "rate_card_updated_at" TIMESTAMPTZ(3);

CREATE TABLE "invitations" (
  "id" UUID NOT NULL,
  "listing_id" UUID NOT NULL,
  "company_id" UUID NOT NULL,
  "talent_id" UUID NOT NULL,
  "invited_by" UUID NOT NULL,
  "message" VARCHAR(500),
  "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
  "thread_id" UUID,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "responded_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "invitations_listing_id_talent_id_key" ON "invitations" ("listing_id", "talent_id");
CREATE INDEX "invitations_talent_idx" ON "invitations" ("talent_id", "created_at" DESC);
CREATE INDEX "invitations_status_expires_idx" ON "invitations" ("status", "expires_at");
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_listing_id_fkey"
  FOREIGN KEY ("listing_id") REFERENCES "listings" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "company_profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_talent_id_fkey"
  FOREIGN KEY ("talent_id") REFERENCES "talent_profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "credit_packs" ("id", "code", "labels", "credits", "price_paise", "active", "sort", "is_popular", "updated_at") VALUES
  (gen_random_uuid(), 'MINI_10', '{"en":"Mini pack"}', 10, 79900, true, 0, false, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'VALUE_25', '{"en":"Value pack"}', 25, 179900, true, 1, true, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'BEST_50', '{"en":"Best value"}', 50, 299900, true, 2, false, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
INSERT INTO "plans" ("id", "code", "labels", "price_paise", "interval", "credits_per_period", "featured_listings_per_period", "perks", "active", "sort", "updated_at") VALUES
  (gen_random_uuid(), 'STARTER', '{"en":"Starter"}', 299900, 'MONTH', 40, 2,
   '{"seats":3,"exports":true,"verifiedClientBadge":true,"prioritySupport":true,"features":"3 team seats\nUnlimited listings · 2 featured slots\nSaved talent lists, applicant filters and exports\nVerified Client badge\nPriority support"}', true, 0, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'GROWTH', '{"en":"Growth"}', 999900, 'MONTH', 150, 8,
   '{"seats":10,"exports":true,"verifiedClientBadge":true,"prioritySupport":true,"features":"10 team seats\nUnlimited listings · 8 featured slots\nSaved talent lists, applicant filters and exports\nVerified Client badge\nPriority support"}', true, 1, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
