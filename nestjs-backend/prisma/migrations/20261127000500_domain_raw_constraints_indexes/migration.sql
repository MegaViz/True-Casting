-- Business-rule constraints, partial/GIN/trigram indexes and triggers that
-- Prisma cannot express (docs/BACKEND_ARCHITECTURE.md §3.3–§3.4). Each one is
-- referenced in a comment on its model in schema.prisma.
SET lock_timeout = '5s';

-- ---------------------------------------------------------------- catalog
ALTER TABLE categories            ADD CONSTRAINT categories_labels_en_chk    CHECK (labels ? 'en');
ALTER TABLE interests             ADD CONSTRAINT interests_labels_en_chk     CHECK (labels ? 'en');
ALTER TABLE niches                ADD CONSTRAINT niches_labels_en_chk        CHECK (labels ? 'en');
ALTER TABLE languages             ADD CONSTRAINT languages_labels_en_chk     CHECK (labels ? 'en');
ALTER TABLE cities                ADD CONSTRAINT cities_labels_en_chk        CHECK (labels ? 'en');
ALTER TABLE scene_comfort_options ADD CONSTRAINT scene_comfort_labels_en_chk CHECK (labels ? 'en');
ALTER TABLE body_types            ADD CONSTRAINT body_types_labels_en_chk    CHECK (labels ? 'en');
ALTER TABLE credit_packs          ADD CONSTRAINT credit_packs_labels_en_chk  CHECK (labels ? 'en');
ALTER TABLE plans                 ADD CONSTRAINT plans_labels_en_chk         CHECK (labels ? 'en');
ALTER TABLE categories            ADD CONSTRAINT categories_track_chk        CHECK (track IN ('CREATOR', 'CASTING', 'BOTH'));

-- ---------------------------------------------------------------- platform
CREATE INDEX outbox_unpublished_idx ON outbox_events (id) WHERE published_at IS NULL;

-- ---------------------------------------------------------------- media
CREATE INDEX media_assets_pending_idx ON media_assets (status, created_at)
  WHERE status IN ('PENDING_UPLOAD', 'UPLOADED');
ALTER TABLE media_assets ADD CONSTRAINT media_assets_size_chk CHECK (size_bytes > 0);

-- ---------------------------------------------------------------- talent
CREATE INDEX talent_search_categories_gin ON talent_profiles USING gin (category_codes) WHERE visibility = 'VISIBLE';
CREATE INDEX talent_search_languages_gin  ON talent_profiles USING gin (language_codes) WHERE visibility = 'VISIBLE';
CREATE INDEX talent_search_city_gender_idx ON talent_profiles (city_id, gender, dob) WHERE visibility = 'VISIBLE';
CREATE INDEX talent_search_followers_idx  ON talent_profiles (followers_total DESC, id) WHERE visibility = 'VISIBLE';
CREATE INDEX talent_search_active_idx     ON talent_profiles (last_active_at DESC NULLS LAST, id) WHERE visibility = 'VISIBLE';
CREATE INDEX talent_name_trgm ON talent_profiles USING gin (display_name gin_trgm_ops, stage_name gin_trgm_ops);
CREATE INDEX talent_minor_dob_idx ON talent_profiles (dob) WHERE is_minor;

ALTER TABLE talent_casting_details
  ADD CONSTRAINT talent_casting_height_chk CHECK (height_cm IS NULL OR height_cm BETWEEN 50 AND 250),
  ADD CONSTRAINT talent_casting_screen_age_chk CHECK (
    screen_age_min IS NULL OR screen_age_max IS NULL OR screen_age_min <= screen_age_max);
ALTER TABLE talent_media ADD CONSTRAINT talent_media_position_chk CHECK (position >= 0 AND position < 10);

CREATE UNIQUE INDEX social_accounts_oauth_once ON social_accounts (platform, external_id)
  WHERE connection = 'OAUTH';

-- ---------------------------------------------------------------- KYC / verification
CREATE INDEX kyc_pending_idx ON kyc_submissions (created_at) WHERE status = 'PENDING';
CREATE UNIQUE INDEX company_verifications_one_open ON company_verifications (company_id)
  WHERE status = 'UNDER_REVIEW';
CREATE UNIQUE INDEX company_profiles_gstin_verified ON company_profiles (gstin)
  WHERE verification_status = 'VERIFIED';
CREATE INDEX company_name_trgm ON company_profiles USING gin (company_name gin_trgm_ops);
ALTER TABLE company_verifications ADD CONSTRAINT company_verifications_reason_chk
  CHECK (status <> 'REJECTED' OR reason IS NOT NULL);
ALTER TABLE kyc_submissions ADD CONSTRAINT kyc_submissions_reason_chk
  CHECK (status <> 'REJECTED' OR reason IS NOT NULL);
ALTER TABLE guardian_consents ADD CONSTRAINT guardian_consents_reason_chk
  CHECK (status <> 'REJECTED' OR reason IS NOT NULL);

-- ---------------------------------------------------------------- credits and billing
ALTER TABLE wallets ADD CONSTRAINT wallets_balance_non_negative CHECK (balance >= 0);
ALTER TABLE credit_ledger ADD CONSTRAINT credit_ledger_delta_non_zero CHECK (delta <> 0);
ALTER TABLE credit_ledger ADD CONSTRAINT credit_ledger_balance_after_chk CHECK (balance_after >= 0);
CREATE UNIQUE INDEX credit_ledger_system_once ON credit_ledger (reason, ref_type, ref_id)
  WHERE reason IN ('SIGNUP_GRANT', 'PURCHASE', 'PLAN_GRANT', 'UNLOCK', 'NO_REPLY_REFUND', 'CHARGEBACK');
CREATE UNIQUE INDEX subscriptions_one_active ON subscriptions (company_id)
  WHERE status IN ('CREATED', 'ACTIVE', 'PAST_DUE');
ALTER TABLE orders ADD CONSTRAINT orders_total_chk
  CHECK (total_paise = taxable_paise + cgst_paise + sgst_paise + igst_paise AND taxable_paise >= 0);
ALTER TABLE invoices ADD CONSTRAINT invoices_total_chk
  CHECK (total_paise = taxable_paise + cgst_paise + sgst_paise + igst_paise);
ALTER TABLE credit_packs ADD CONSTRAINT credit_packs_positive_chk CHECK (credits > 0 AND price_paise >= 0);

-- ---------------------------------------------------------------- listings
CREATE INDEX listings_live_feed_idx ON listings (type, published_at DESC, id DESC) WHERE status = 'LIVE';
CREATE INDEX listings_live_featured_idx ON listings (type, featured_until DESC) WHERE status = 'LIVE' AND is_featured;
CREATE INDEX listings_live_categories_gin ON listings USING gin (category_codes) WHERE status = 'LIVE';
CREATE INDEX listings_live_languages_gin  ON listings USING gin (language_codes) WHERE status = 'LIVE';
CREATE INDEX listings_live_cities_gin     ON listings USING gin (city_ids)       WHERE status = 'LIVE';
CREATE INDEX listings_title_trgm          ON listings USING gin (title gin_trgm_ops);
CREATE INDEX listings_review_queue_idx    ON listings (submitted_at) WHERE status = 'UNDER_REVIEW';
CREATE INDEX listings_company_idx         ON listings (company_id, status, updated_at DESC);
CREATE INDEX listings_apply_by_idx        ON listings (apply_by) WHERE status = 'LIVE' AND accepting_applications;
ALTER TABLE listings
  ADD CONSTRAINT listings_budget_chk CHECK (
    budget_min_paise IS NULL OR budget_max_paise IS NULL OR budget_min_paise <= budget_max_paise),
  ADD CONSTRAINT listings_scene_codes_casting_only CHECK (type = 'CASTING' OR scene_disclosure_codes = '{}'),
  ADD CONSTRAINT listings_reject_reason_chk CHECK (status <> 'REJECTED' OR reject_reason IS NOT NULL),
  ADD CONSTRAINT listings_age_chk CHECK (age_min IS NULL OR age_max IS NULL OR age_min <= age_max);
ALTER TABLE listing_roles ADD CONSTRAINT listing_roles_age_chk
  CHECK (age_min IS NULL OR age_max IS NULL OR age_min <= age_max);

-- ---------------------------------------------------------------- applications
-- NULLS NOT DISTINCT: one application per (listing, role) and one per collab
-- (role NULL). The always-true predicate keeps Prisma from reporting drift.
CREATE UNIQUE INDEX applications_unique_apply ON applications (listing_id, role_id, talent_id) NULLS NOT DISTINCT
  WHERE talent_id IS NOT NULL;
CREATE UNIQUE INDEX negotiations_one_pending ON negotiations (application_id) WHERE status = 'PENDING';

-- ---------------------------------------------------------------- chat
CREATE INDEX chat_threads_refund_due_idx ON chat_threads (refund_due_at) WHERE refund_status = 'PENDING';
CREATE INDEX chat_messages_flagged_idx ON chat_messages (created_at) WHERE moderation = 'FLAGGED';
CREATE INDEX chat_messages_created_brin ON chat_messages USING brin (created_at);

-- ---------------------------------------------------------------- notifications
CREATE INDEX notifications_unread_idx ON notifications (member_id) WHERE read_at IS NULL;

-- ---------------------------------------------------------------- safety
CREATE UNIQUE INDEX reports_one_open_per_reporter ON reports (reporter_member_id, target_type, target_id)
  WHERE status <> 'RESOLVED';
ALTER TABLE blocks ADD CONSTRAINT blocks_not_self CHECK (blocker_member_id <> blocked_member_id);
ALTER TABLE banners ADD CONSTRAINT banners_window_chk CHECK (starts_at < ends_at);

CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_append_only_trg
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
