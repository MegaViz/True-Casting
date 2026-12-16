-- Product domain tables (M1–M9). Constraints Prisma cannot express are in the
-- next migration (*_domain_raw_constraints_indexes).
SET lock_timeout = '5s';

-- CreateEnum
CREATE TYPE "DevicePlatform" AS ENUM ('ANDROID', 'IOS', 'WEB');

-- CreateEnum
CREATE TYPE "ConsentKind" AS ENUM ('TERMS', 'PRIVACY', 'WHATSAPP_OPT_IN', 'MARKETING', 'GUARDIAN_CONSENT');

-- CreateEnum
CREATE TYPE "CategoryKind" AS ENUM ('TALENT', 'COMPANY');

-- CreateEnum
CREATE TYPE "MediaBucket" AS ENUM ('PUBLIC_MEDIA', 'PRIVATE_DOCS', 'PRIVATE_MEDIA');

-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('PROFILE_PHOTO', 'CASTING_PHOTO', 'SAMPLE_REEL', 'SHOWREEL', 'AUDITION', 'KYC_DOC', 'SELFIE', 'VERIFICATION_DOC', 'LOGO', 'BANNER', 'LISTING_REF', 'INVOICE_PDF', 'DATA_EXPORT');

-- CreateEnum
CREATE TYPE "MediaStatus" AS ENUM ('PENDING_UPLOAD', 'UPLOADED', 'PROCESSING', 'READY', 'FAILED', 'DELETED');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "ProfileVisibility" AS ENUM ('VISIBLE', 'HIDDEN_PENDING_CONSENT', 'HIDDEN_BY_ADMIN', 'HIDDEN_BY_USER');

-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('NOT_SUBMITTED', 'PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SocialPlatform" AS ENUM ('INSTAGRAM', 'YOUTUBE', 'FACEBOOK');

-- CreateEnum
CREATE TYPE "SocialConnection" AS ENUM ('OAUTH', 'MANUAL');

-- CreateEnum
CREATE TYPE "TalentMediaSlot" AS ENUM ('CASTING_PHOTO', 'SAMPLE_REEL', 'SHOWREEL', 'PORTFOLIO');

-- CreateEnum
CREATE TYPE "GuardianRelationship" AS ENUM ('PARENT', 'LEGAL_GUARDIAN');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "KycSubject" AS ENUM ('SELF', 'GUARDIAN', 'CHILD');

-- CreateEnum
CREATE TYPE "KycDocType" AS ENUM ('AADHAAR', 'PAN');

-- CreateEnum
CREATE TYPE "CompanyVerificationStatus" AS ENUM ('NOT_SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "LedgerReason" AS ENUM ('SIGNUP_GRANT', 'PURCHASE', 'PLAN_GRANT', 'UNLOCK', 'NO_REPLY_REFUND', 'ADMIN_GRANT', 'ADMIN_DEBIT', 'EXPIRY', 'CHARGEBACK');

-- CreateEnum
CREATE TYPE "PlanInterval" AS ENUM ('MONTH', 'QUARTER', 'YEAR');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('CREATED', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "OrderKind" AS ENUM ('CREDIT_PACK', 'FEATURED_LISTING', 'PLAN_PERIOD');

-- CreateEnum
CREATE TYPE "OrderChannel" AS ENUM ('WEB', 'IN_APP_GATEWAY', 'APPLE_IAP', 'GOOGLE_PLAY');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('CREATED', 'PAID', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'CAPTURED', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ListingType" AS ENUM ('COLLAB', 'CASTING');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'UNDER_REVIEW', 'LIVE', 'CLOSED', 'COMPLETED', 'REJECTED', 'REMOVED');

-- CreateEnum
CREATE TYPE "CompensationType" AS ENUM ('PAID', 'BARTER', 'AFFILIATE', 'REIMBURSEMENT', 'UNPAID');

-- CreateEnum
CREATE TYPE "PayUnit" AS ENUM ('DAY', 'PROJECT');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('APPLIED', 'SHORTLISTED', 'SELECTED', 'DECLINED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ActorKind" AS ENUM ('TALENT', 'COMPANY', 'ADMIN', 'SYSTEM');

-- CreateEnum
CREATE TYPE "NegotiationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "AuditionStatus" AS ENUM ('UPLOADING', 'UPLOADED', 'FAILED', 'SUBMITTED', 'VIEWED');

-- CreateEnum
CREATE TYPE "ThreadRefundStatus" AS ENUM ('PENDING', 'NOT_DUE', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ThreadStatus" AS ENUM ('OPEN', 'CLOSED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "MessageKind" AS ENUM ('TEXT', 'SYSTEM', 'AGREED_TERMS', 'POST_LINK');

-- CreateEnum
CREATE TYPE "ModerationState" AS ENUM ('CLEAN', 'FLAGGED', 'REVIEWED', 'REMOVED');

-- CreateEnum
CREATE TYPE "AgreedTermsStatus" AS ENUM ('PROPOSED', 'CONFIRMED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "TermLanguage" AS ENUM ('en', 'te', 'hi', 'translit');

-- CreateEnum
CREATE TYPE "TermMatch" AS ENUM ('WORD', 'SUBSTRING', 'REGEX');

-- CreateEnum
CREATE TYPE "TermSeverity" AS ENUM ('LOW', 'HIGH');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('PUSH', 'WHATSAPP', 'EMAIL');

-- CreateEnum
CREATE TYPE "NotificationCategory" AS ENUM ('APPLICATION_STATUS', 'MESSAGES', 'MATCHES', 'VERIFICATION', 'BILLING', 'MARKETING', 'ACCOUNT');

-- CreateEnum
CREATE TYPE "DeliveryChannel" AS ENUM ('SOCKET', 'PUSH', 'WHATSAPP', 'EMAIL');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('QUEUED', 'SENT', 'SKIPPED', 'FAILED');

-- CreateEnum
CREATE TYPE "ReportSource" AS ENUM ('CHAT', 'PROFILE', 'LISTING', 'AUTO_FLAG');

-- CreateEnum
CREATE TYPE "ReportTargetType" AS ENUM ('MEMBER', 'LISTING', 'MESSAGE', 'THREAD');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('SPAM', 'HARASSMENT', 'ABUSIVE_LANGUAGE', 'FAKE_PROFILE', 'SCAM', 'NUDITY_SEXUAL', 'MINOR_SAFETY', 'CONTACT_SHARING', 'PAYMENT_DISPUTE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ReportResolution" AS ENUM ('DISMISSED', 'WARNED', 'SUSPENDED', 'BLOCKED', 'LISTING_REMOVED', 'MESSAGE_REMOVED');

-- CreateEnum
CREATE TYPE "ModerationActionKind" AS ENUM ('DISMISS', 'WARN', 'SUSPEND', 'BLOCK', 'REACTIVATE', 'REMOVE_LISTING', 'REMOVE_MESSAGE');

-- CreateEnum
CREATE TYPE "BannerPlacement" AS ENUM ('TALENT_HOME', 'COMPANY_HOME', 'COLLAB_FEED', 'CASTING_FEED', 'WEB_LANDING');

-- CreateEnum
CREATE TYPE "BannerAudience" AS ENUM ('ALL', 'TALENT', 'COMPANY');

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "device_id" VARCHAR(64) NOT NULL,
    "platform" "DevicePlatform" NOT NULL,
    "push_token" TEXT,
    "app_version" VARCHAR(32),
    "locale" "Locale",
    "last_active_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_consents" (
    "member_id" UUID NOT NULL,
    "kind" "ConsentKind" NOT NULL,
    "version" VARCHAR(32) NOT NULL,
    "granted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(3),
    "ip" TEXT,
    "user_agent" TEXT,

    CONSTRAINT "member_consents_pkey" PRIMARY KEY ("member_id","kind","version")
);

-- CreateTable
CREATE TABLE "account_deletion_requests" (
    "member_id" UUID NOT NULL,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scheduled_for" TIMESTAMPTZ(3) NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "account_deletion_requests_pkey" PRIMARY KEY ("member_id")
);

-- CreateTable
CREATE TABLE "admin_invites" (
    "id" UUID NOT NULL,
    "email" CITEXT NOT NULL,
    "role" "MemberRole" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "invited_by" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" BIGSERIAL NOT NULL,
    "aggregate_type" VARCHAR(64) NOT NULL,
    "aggregate_id" VARCHAR(64) NOT NULL,
    "event_type" VARCHAR(96) NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(3),

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_config" (
    "key" VARCHAR(64) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by" UUID,

    CONSTRAINT "app_config_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "key" VARCHAR(200) NOT NULL,
    "member_id" UUID NOT NULL,
    "route" VARCHAR(200) NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "status_code" INTEGER NOT NULL,
    "response" JSONB NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "daily_metrics" (
    "day" DATE NOT NULL,
    "metric" VARCHAR(64) NOT NULL,
    "dimension" VARCHAR(64) NOT NULL DEFAULT '',
    "value" BIGINT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "daily_metrics_pkey" PRIMARY KEY ("day","metric","dimension")
);

-- CreateTable
CREATE TABLE "categories" (
    "code" VARCHAR(48) NOT NULL,
    "kind" "CategoryKind" NOT NULL,
    "track" VARCHAR(16) NOT NULL DEFAULT 'CASTING',
    "labels" JSONB NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "interests" (
    "code" VARCHAR(48) NOT NULL,
    "labels" JSONB NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "interests_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "niches" (
    "code" VARCHAR(48) NOT NULL,
    "labels" JSONB NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "niches_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "languages" (
    "code" VARCHAR(8) NOT NULL,
    "labels" JSONB NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "languages_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "cities" (
    "id" SERIAL NOT NULL,
    "labels" JSONB NOT NULL,
    "state" VARCHAR(64) NOT NULL,
    "state_code" CHAR(2) NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scene_comfort_options" (
    "code" VARCHAR(48) NOT NULL,
    "labels" JSONB NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "scene_comfort_options_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "body_types" (
    "code" VARCHAR(48) NOT NULL,
    "labels" JSONB NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "body_types_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "disclosure_texts" (
    "code" VARCHAR(48) NOT NULL,
    "version" INTEGER NOT NULL,
    "body" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disclosure_texts_pkey" PRIMARY KEY ("code","version")
);

-- CreateTable
CREATE TABLE "rate_benchmarks" (
    "id" UUID NOT NULL,
    "category_code" VARCHAR(48) NOT NULL,
    "follower_tier" VARCHAR(16) NOT NULL,
    "city_id" INTEGER,
    "min_paise" BIGINT NOT NULL,
    "max_paise" BIGINT NOT NULL,

    CONSTRAINT "rate_benchmarks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_settings" (
    "key" VARCHAR(64) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by" UUID,

    CONSTRAINT "pricing_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "owner_member_id" UUID NOT NULL,
    "bucket" "MediaBucket" NOT NULL,
    "object_key" TEXT NOT NULL,
    "kind" "MediaKind" NOT NULL,
    "mime" VARCHAR(100) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "file_name" VARCHAR(200),
    "width" INTEGER,
    "height" INTEGER,
    "duration_ms" INTEGER,
    "sha256" VARCHAR(64),
    "status" "MediaStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
    "multipart_upload_id" TEXT,
    "part_size" INTEGER,
    "variants" JSONB,
    "failure_reason" TEXT,
    "uploaded_at" TIMESTAMPTZ(3),
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "talent_profiles" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "display_name" VARCHAR(80) NOT NULL DEFAULT '',
    "stage_name" VARCHAR(80),
    "gender" "Gender",
    "dob" DATE,
    "city_id" INTEGER,
    "bio" VARCHAR(1000),
    "language_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "category_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "interest_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "profile_photo_media_id" UUID,
    "is_minor" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "ProfileVisibility" NOT NULL DEFAULT 'VISIBLE',
    "kyc_status" "KycStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
    "followers_total" BIGINT NOT NULL DEFAULT 0,
    "primary_platform" "SocialPlatform",
    "min_rate_paise" BIGINT,
    "day_rate_paise" BIGINT,
    "rates_note" VARCHAR(500),
    "completeness" SMALLINT NOT NULL DEFAULT 0,
    "guardian_name" VARCHAR(120),
    "guardian_relationship" "GuardianRelationship",
    "last_active_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "talent_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "talent_creator_details" (
    "talent_id" UUID NOT NULL,
    "niche_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rate_card" JSONB NOT NULL DEFAULT '[]',
    "audience_notes" VARCHAR(500),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "talent_creator_details_pkey" PRIMARY KEY ("talent_id")
);

-- CreateTable
CREATE TABLE "social_accounts" (
    "id" UUID NOT NULL,
    "talent_id" UUID NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "external_id" TEXT,
    "handle" VARCHAR(100) NOT NULL,
    "profile_url" VARCHAR(300),
    "followers" BIGINT NOT NULL DEFAULT 0,
    "avg_views" BIGINT,
    "engagement_rate" DECIMAL(5,2),
    "connection" "SocialConnection" NOT NULL DEFAULT 'MANUAL',
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "access_token_enc" TEXT,
    "refresh_token_enc" TEXT,
    "token_expires_at" TIMESTAMPTZ(3),
    "last_synced_at" TIMESTAMPTZ(3),
    "sync_status" VARCHAR(32),
    "sync_error" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "social_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "talent_casting_details" (
    "talent_id" UUID NOT NULL,
    "height_cm" SMALLINT,
    "body_type" VARCHAR(48),
    "screen_age_min" SMALLINT,
    "screen_age_max" SMALLINT,
    "scene_comfort_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "scene_comfort_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "day_rate_paise" BIGINT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "talent_casting_details_pkey" PRIMARY KEY ("talent_id")
);

-- CreateTable
CREATE TABLE "talent_media" (
    "talent_id" UUID NOT NULL,
    "media_id" UUID NOT NULL,
    "slot" "TalentMediaSlot" NOT NULL,
    "position" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "talent_media_pkey" PRIMARY KEY ("talent_id","media_id")
);

-- CreateTable
CREATE TABLE "guardian_consents" (
    "talent_id" UUID NOT NULL,
    "guardian_name" VARCHAR(120) NOT NULL,
    "relationship" "GuardianRelationship" NOT NULL,
    "guardian_kyc_id" UUID NOT NULL,
    "child_kyc_id" UUID NOT NULL,
    "relationship_proof_media_id" UUID NOT NULL,
    "consent_text_version" INTEGER NOT NULL,
    "consented_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "reason" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "guardian_consents_pkey" PRIMARY KEY ("talent_id")
);

-- CreateTable
CREATE TABLE "kyc_submissions" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "subject" "KycSubject" NOT NULL,
    "doc_type" "KycDocType" NOT NULL,
    "id_last4" VARCHAR(4) NOT NULL,
    "id_hash" VARCHAR(64),
    "doc_media_ids" UUID[],
    "selfie_media_id" UUID,
    "provider" VARCHAR(32) NOT NULL DEFAULT 'manual',
    "provider_ref" TEXT,
    "provider_status" TEXT,
    "face_match_score" DECIMAL(5,2),
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "documents_purged_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "kyc_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_profiles" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "company_name" VARCHAR(120) NOT NULL DEFAULT '',
    "representative_name" VARCHAR(120),
    "designation" VARCHAR(80),
    "work_email" CITEXT,
    "work_email_verified_at" TIMESTAMPTZ(3),
    "work_email_is_freemail" BOOLEAN NOT NULL DEFAULT false,
    "category_code" VARCHAR(48),
    "city_id" INTEGER,
    "website" VARCHAR(300),
    "logo_media_id" UUID,
    "about" VARCHAR(2000),
    "gstin" VARCHAR(15),
    "billing_state_code" CHAR(2),
    "billing_address" JSONB,
    "verification_status" "CompanyVerificationStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
    "verified_at" TIMESTAMPTZ(3),
    "signup_credits_granted_at" TIMESTAMPTZ(3),
    "applicant_digest_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "company_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_verifications" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "gstin" VARCHAR(15) NOT NULL,
    "document_media_ids" UUID[],
    "provider_result" JSONB,
    "status" "CompanyVerificationStatus" NOT NULL DEFAULT 'UNDER_REVIEW',
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "reason" TEXT,
    "sla_alerted_at" TIMESTAMPTZ(3),
    "documents_purged_at" TIMESTAMPTZ(3),

    CONSTRAINT "company_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "company_id" UUID NOT NULL,
    "balance" INTEGER NOT NULL DEFAULT 0,
    "lifetime_purchased" INTEGER NOT NULL DEFAULT 0,
    "lifetime_spent" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("company_id")
);

-- CreateTable
CREATE TABLE "credit_ledger" (
    "id" BIGSERIAL NOT NULL,
    "company_id" UUID NOT NULL,
    "delta" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "reason" "LedgerReason" NOT NULL,
    "ref_type" VARCHAR(32),
    "ref_id" VARCHAR(64),
    "actor_member_id" UUID,
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_packs" (
    "id" UUID NOT NULL,
    "code" VARCHAR(48) NOT NULL,
    "labels" JSONB NOT NULL,
    "credits" INTEGER NOT NULL,
    "price_paise" BIGINT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "valid_from" TIMESTAMPTZ(3),
    "valid_to" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "credit_packs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plans" (
    "id" UUID NOT NULL,
    "code" VARCHAR(48) NOT NULL,
    "labels" JSONB NOT NULL,
    "audience" "AccountType" NOT NULL DEFAULT 'COMPANY',
    "price_paise" BIGINT NOT NULL,
    "interval" "PlanInterval" NOT NULL,
    "credits_per_period" INTEGER NOT NULL,
    "featured_listings_per_period" INTEGER NOT NULL DEFAULT 0,
    "perks" JSONB NOT NULL DEFAULT '{}',
    "provider_plan_id" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'CREATED',
    "provider_subscription_id" TEXT,
    "current_period_start" TIMESTAMPTZ(3),
    "current_period_end" TIMESTAMPTZ(3),
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "featured_remaining" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "kind" "OrderKind" NOT NULL,
    "item_ref" VARCHAR(64) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "taxable_paise" BIGINT NOT NULL,
    "cgst_paise" BIGINT NOT NULL,
    "sgst_paise" BIGINT NOT NULL,
    "igst_paise" BIGINT NOT NULL,
    "total_paise" BIGINT NOT NULL,
    "channel" "OrderChannel" NOT NULL DEFAULT 'WEB',
    "status" "OrderStatus" NOT NULL DEFAULT 'CREATED',
    "provider" VARCHAR(32) NOT NULL,
    "provider_order_id" TEXT,
    "idempotency_key" VARCHAR(200) NOT NULL,
    "billing_snapshot" JSONB NOT NULL,
    "fulfilled_at" TIMESTAMPTZ(3),
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "provider_payment_id" TEXT NOT NULL,
    "method" VARCHAR(32),
    "status" "PaymentStatus" NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "captured_at" TIMESTAMPTZ(3),
    "raw" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_webhook_events" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "event_id" TEXT NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "payload" JSONB NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),
    "error" TEXT,

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "invoice_number" VARCHAR(32) NOT NULL,
    "financial_year" VARCHAR(7) NOT NULL,
    "order_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "seller_gstin" VARCHAR(15),
    "buyer_gstin" VARCHAR(15),
    "buyer_name" VARCHAR(200) NOT NULL,
    "place_of_supply" CHAR(2) NOT NULL,
    "taxable_paise" BIGINT NOT NULL,
    "cgst_paise" BIGINT NOT NULL,
    "sgst_paise" BIGINT NOT NULL,
    "igst_paise" BIGINT NOT NULL,
    "total_paise" BIGINT NOT NULL,
    "line_items" JSONB NOT NULL,
    "pdf_media_id" UUID,
    "issued_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_sequences" (
    "series" VARCHAR(8) NOT NULL,
    "financial_year" VARCHAR(7) NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "invoice_sequences_pkey" PRIMARY KEY ("series","financial_year")
);

-- CreateTable
CREATE TABLE "credit_notes" (
    "id" UUID NOT NULL,
    "credit_note_number" VARCHAR(32) NOT NULL,
    "financial_year" VARCHAR(7) NOT NULL,
    "invoice_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "taxable_paise" BIGINT NOT NULL,
    "cgst_paise" BIGINT NOT NULL,
    "sgst_paise" BIGINT NOT NULL,
    "igst_paise" BIGINT NOT NULL,
    "total_paise" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "issued_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listings" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "type" "ListingType" NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "title" VARCHAR(140) NOT NULL DEFAULT '',
    "description" VARCHAR(5000) NOT NULL DEFAULT '',
    "slug" VARCHAR(160) NOT NULL,
    "category_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "language_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "city_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "is_remote" BOOLEAN NOT NULL DEFAULT false,
    "platforms" "SocialPlatform"[] DEFAULT ARRAY[]::"SocialPlatform"[],
    "compensation_type" "CompensationType",
    "budget_min_paise" BIGINT,
    "budget_max_paise" BIGINT,
    "barter_details" VARCHAR(1000),
    "barter_value_paise" BIGINT,
    "affiliate_terms" VARCHAR(1000),
    "reimbursement_cap_paise" BIGINT,
    "deliverables" JSONB NOT NULL DEFAULT '[]',
    "gender_pref" "Gender"[] DEFAULT ARRAY[]::"Gender"[],
    "age_min" SMALLINT,
    "age_max" SMALLINT,
    "follower_min" BIGINT,
    "niche_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "apply_by" DATE,
    "shoot_start" DATE,
    "shoot_end" DATE,
    "location_text" VARCHAR(200),
    "scene_disclosure_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "scene_disclosure_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "content_disclosure" VARCHAR(1000),
    "ad_disclosure_required" BOOLEAN NOT NULL DEFAULT true,
    "has_child_roles" BOOLEAN NOT NULL DEFAULT false,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "featured_until" TIMESTAMPTZ(3),
    "reject_reason" TEXT,
    "submitted_at" TIMESTAMPTZ(3),
    "published_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "accepting_applications" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_roles" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "gender" "Gender",
    "age_min" SMALLINT,
    "age_max" SMALLINT,
    "is_child_role" BOOLEAN NOT NULL DEFAULT false,
    "description" VARCHAR(2000),
    "pay_paise" BIGINT,
    "pay_unit" "PayUnit",
    "openings" SMALLINT NOT NULL DEFAULT 1,
    "audition_required" BOOLEAN NOT NULL DEFAULT false,
    "audition_instructions" VARCHAR(2000),
    "sort" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_media" (
    "listing_id" UUID NOT NULL,
    "media_id" UUID NOT NULL,
    "sort" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_media_pkey" PRIMARY KEY ("listing_id","media_id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "role_id" UUID,
    "talent_id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'APPLIED',
    "quote_paise" BIGINT,
    "pitch" VARCHAR(1000),
    "agreed_paise" BIGINT,
    "profile_snapshot" JSONB NOT NULL,
    "ad_disclosure_version" INTEGER,
    "ad_disclosure_accepted_at" TIMESTAMPTZ(3),
    "scene_disclosure_version" INTEGER,
    "scene_disclosure_accepted_at" TIMESTAMPTZ(3),
    "guardian_notice_ack_at" TIMESTAMPTZ(3),
    "audition_video_id" UUID,
    "shortlisted_at" TIMESTAMPTZ(3),
    "selected_at" TIMESTAMPTZ(3),
    "declined_at" TIMESTAMPTZ(3),
    "decline_reason" VARCHAR(500),
    "withdrawn_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_events" (
    "id" BIGSERIAL NOT NULL,
    "application_id" UUID NOT NULL,
    "from_status" "ApplicationStatus",
    "to_status" "ApplicationStatus" NOT NULL,
    "actor_member_id" UUID,
    "actor_kind" "ActorKind" NOT NULL,
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "negotiations" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "requested_paise" BIGINT NOT NULL,
    "reason" VARCHAR(500),
    "status" "NegotiationStatus" NOT NULL DEFAULT 'PENDING',
    "responded_by" UUID,
    "responded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "negotiations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audition_videos" (
    "id" UUID NOT NULL,
    "application_id" UUID,
    "talent_id" UUID NOT NULL,
    "media_id" UUID NOT NULL,
    "status" "AuditionStatus" NOT NULL DEFAULT 'UPLOADING',
    "attempts" SMALLINT NOT NULL DEFAULT 1,
    "failure_reason" TEXT,
    "first_viewed_at" TIMESTAMPTZ(3),
    "first_viewed_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "audition_videos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shortlists" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "shortlists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shortlist_items" (
    "shortlist_id" UUID NOT NULL,
    "talent_id" UUID NOT NULL,
    "note" VARCHAR(500),
    "listing_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shortlist_items_pkey" PRIMARY KEY ("shortlist_id","talent_id")
);

-- CreateTable
CREATE TABLE "chat_threads" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "application_id" UUID,
    "company_id" UUID NOT NULL,
    "talent_id" UUID NOT NULL,
    "company_member_id" UUID NOT NULL,
    "talent_member_id" UUID NOT NULL,
    "unlock_ledger_id" BIGINT,
    "unlocked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "refund_due_at" TIMESTAMPTZ(3) NOT NULL,
    "refund_status" "ThreadRefundStatus" NOT NULL DEFAULT 'PENDING',
    "first_company_msg_at" TIMESTAMPTZ(3),
    "first_talent_reply_at" TIMESTAMPTZ(3),
    "contacts_revealed_at" TIMESTAMPTZ(3),
    "status" "ThreadStatus" NOT NULL DEFAULT 'OPEN',
    "last_message_id" BIGINT,
    "last_message_at" TIMESTAMPTZ(3),
    "last_message_preview" VARCHAR(140),
    "mask_hits_total" INTEGER NOT NULL DEFAULT 0,
    "contact_flagged_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "chat_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" BIGSERIAL NOT NULL,
    "thread_id" UUID NOT NULL,
    "sender_member_id" UUID,
    "kind" "MessageKind" NOT NULL DEFAULT 'TEXT',
    "body_masked" VARCHAR(2000) NOT NULL,
    "body_original_enc" TEXT,
    "mask_hits" SMALLINT NOT NULL DEFAULT 0,
    "moderation" "ModerationState" NOT NULL DEFAULT 'CLEAN',
    "meta" JSONB,
    "client_msg_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_read_state" (
    "thread_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "last_read_message_id" BIGINT NOT NULL DEFAULT 0,
    "muted" BOOLEAN NOT NULL DEFAULT false,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "chat_read_state_pkey" PRIMARY KEY ("thread_id","member_id")
);

-- CreateTable
CREATE TABLE "agreed_terms" (
    "id" UUID NOT NULL,
    "thread_id" UUID NOT NULL,
    "application_id" UUID,
    "amount_paise" BIGINT NOT NULL,
    "deliverables" VARCHAR(2000) NOT NULL,
    "start_date" DATE,
    "end_date" DATE,
    "due_dates" JSONB,
    "notes" VARCHAR(2000),
    "version" INTEGER NOT NULL,
    "proposed_by" UUID NOT NULL,
    "status" "AgreedTermsStatus" NOT NULL DEFAULT 'PROPOSED',
    "confirmed_by" UUID,
    "confirmed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agreed_terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offensive_terms" (
    "id" UUID NOT NULL,
    "term" VARCHAR(120) NOT NULL,
    "language" "TermLanguage" NOT NULL,
    "match" "TermMatch" NOT NULL DEFAULT 'WORD',
    "severity" "TermSeverity" NOT NULL DEFAULT 'LOW',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offensive_terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "params" JSONB NOT NULL DEFAULT '{}',
    "deep_link" VARCHAR(300),
    "dedupe_key" VARCHAR(160),
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "member_id" UUID NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "category" "NotificationCategory" NOT NULL,
    "enabled" BOOLEAN NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("member_id","channel","category")
);

-- CreateTable
CREATE TABLE "notification_deliveries" (
    "id" BIGSERIAL NOT NULL,
    "notification_id" UUID NOT NULL,
    "channel" "DeliveryChannel" NOT NULL,
    "provider_message_id" TEXT,
    "status" "DeliveryStatus" NOT NULL,
    "error" TEXT,
    "attempts" SMALLINT NOT NULL DEFAULT 1,
    "cost_paise" BIGINT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "reporter_member_id" UUID,
    "source" "ReportSource" NOT NULL,
    "target_type" "ReportTargetType" NOT NULL,
    "target_id" VARCHAR(64) NOT NULL,
    "target_member_id" UUID,
    "reason" "ReportReason" NOT NULL,
    "details" VARCHAR(2000),
    "priority" SMALLINT NOT NULL DEFAULT 2,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "assigned_to" UUID,
    "resolution" "ReportResolution",
    "resolution_note" VARCHAR(2000),
    "resolved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocks" (
    "blocker_member_id" UUID NOT NULL,
    "blocked_member_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocks_pkey" PRIMARY KEY ("blocker_member_id","blocked_member_id")
);

-- CreateTable
CREATE TABLE "moderation_actions" (
    "id" UUID NOT NULL,
    "actor_member_id" UUID NOT NULL,
    "action" "ModerationActionKind" NOT NULL,
    "target_type" VARCHAR(32) NOT NULL,
    "target_id" VARCHAR(64) NOT NULL,
    "report_id" UUID,
    "reason" VARCHAR(2000) NOT NULL,
    "expires_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "actor_member_id" UUID,
    "actor_role" VARCHAR(16),
    "action" VARCHAR(96) NOT NULL,
    "entity_type" VARCHAR(48) NOT NULL,
    "entity_id" VARCHAR(64) NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "reason" VARCHAR(2000),
    "ip" VARCHAR(64),
    "user_agent" VARCHAR(512),
    "request_id" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "banners" (
    "id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "image_media_id" UUID NOT NULL,
    "deep_link" VARCHAR(300),
    "placement" "BannerPlacement" NOT NULL,
    "audience" "BannerAudience" NOT NULL DEFAULT 'ALL',
    "locales" "Locale"[] DEFAULT ARRAY[]::"Locale"[],
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "banners_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "devices_push_token_key" ON "devices"("push_token");

-- CreateIndex
CREATE UNIQUE INDEX "devices_member_id_device_id_key" ON "devices"("member_id", "device_id");

-- CreateIndex
CREATE INDEX "account_deletion_requests_scheduled_for_idx" ON "account_deletion_requests"("scheduled_for");

-- CreateIndex
CREATE UNIQUE INDEX "admin_invites_token_hash_key" ON "admin_invites"("token_hash");

-- CreateIndex
CREATE INDEX "admin_invites_email_idx" ON "admin_invites"("email");

-- CreateIndex
CREATE INDEX "outbox_events_published_at_idx" ON "outbox_events"("published_at");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE INDEX "categories_kind_active_sort_idx" ON "categories"("kind", "active", "sort");

-- CreateIndex
CREATE INDEX "cities_state_code_idx" ON "cities"("state_code");

-- CreateIndex
CREATE UNIQUE INDEX "rate_benchmarks_category_code_follower_tier_city_id_key" ON "rate_benchmarks"("category_code", "follower_tier", "city_id");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_object_key_key" ON "media_assets"("object_key");

-- CreateIndex
CREATE INDEX "media_assets_owner_member_id_kind_idx" ON "media_assets"("owner_member_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "talent_profiles_member_id_key" ON "talent_profiles"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "social_accounts_talent_id_platform_key" ON "social_accounts"("talent_id", "platform");

-- CreateIndex
CREATE UNIQUE INDEX "talent_media_talent_id_slot_position_key" ON "talent_media"("talent_id", "slot", "position");

-- CreateIndex
CREATE INDEX "guardian_consents_status_consented_at_idx" ON "guardian_consents"("status", "consented_at");

-- CreateIndex
CREATE INDEX "kyc_submissions_member_id_subject_created_at_idx" ON "kyc_submissions"("member_id", "subject", "created_at");

-- CreateIndex
CREATE INDEX "kyc_submissions_id_hash_idx" ON "kyc_submissions"("id_hash");

-- CreateIndex
CREATE UNIQUE INDEX "company_profiles_member_id_key" ON "company_profiles"("member_id");

-- CreateIndex
CREATE INDEX "company_verifications_status_submitted_at_idx" ON "company_verifications"("status", "submitted_at");

-- CreateIndex
CREATE INDEX "company_verifications_company_id_submitted_at_idx" ON "company_verifications"("company_id", "submitted_at");

-- CreateIndex
CREATE INDEX "credit_ledger_company_id_id_idx" ON "credit_ledger"("company_id", "id" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "credit_packs_code_key" ON "credit_packs"("code");

-- CreateIndex
CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_provider_subscription_id_key" ON "subscriptions"("provider_subscription_id");

-- CreateIndex
CREATE INDEX "subscriptions_company_id_status_idx" ON "subscriptions"("company_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "orders_provider_order_id_key" ON "orders"("provider_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_idempotency_key_key" ON "orders"("idempotency_key");

-- CreateIndex
CREATE INDEX "orders_company_id_created_at_idx" ON "orders"("company_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "orders_status_created_at_idx" ON "orders"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_payment_id_key" ON "payments"("provider_payment_id");

-- CreateIndex
CREATE INDEX "payments_order_id_idx" ON "payments"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_webhook_events_event_id_key" ON "payment_webhook_events"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoice_number_key" ON "invoices"("invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_order_id_key" ON "invoices"("order_id");

-- CreateIndex
CREATE INDEX "invoices_company_id_issued_at_idx" ON "invoices"("company_id", "issued_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_credit_note_number_key" ON "credit_notes"("credit_note_number");

-- CreateIndex
CREATE UNIQUE INDEX "credit_notes_invoice_id_key" ON "credit_notes"("invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "listings_slug_key" ON "listings"("slug");

-- CreateIndex
CREATE INDEX "listing_roles_listing_id_sort_idx" ON "listing_roles"("listing_id", "sort");

-- CreateIndex
CREATE UNIQUE INDEX "applications_audition_video_id_key" ON "applications"("audition_video_id");

-- CreateIndex
CREATE INDEX "applications_listing_id_status_created_at_idx" ON "applications"("listing_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "applications_talent_id_created_at_idx" ON "applications"("talent_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "applications_company_id_status_updated_at_idx" ON "applications"("company_id", "status", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "application_events_application_id_id_idx" ON "application_events"("application_id", "id");

-- CreateIndex
CREATE INDEX "negotiations_application_id_created_at_idx" ON "negotiations"("application_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "audition_videos_application_id_key" ON "audition_videos"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "audition_videos_media_id_key" ON "audition_videos"("media_id");

-- CreateIndex
CREATE INDEX "audition_videos_status_created_at_idx" ON "audition_videos"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "shortlists_company_id_name_key" ON "shortlists"("company_id", "name");

-- CreateIndex
CREATE INDEX "shortlist_items_talent_id_idx" ON "shortlist_items"("talent_id");

-- CreateIndex
CREATE INDEX "chat_threads_company_member_id_last_message_at_idx" ON "chat_threads"("company_member_id", "last_message_at" DESC);

-- CreateIndex
CREATE INDEX "chat_threads_talent_member_id_last_message_at_idx" ON "chat_threads"("talent_member_id", "last_message_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "chat_threads_company_id_talent_id_listing_id_key" ON "chat_threads"("company_id", "talent_id", "listing_id");

-- CreateIndex
CREATE INDEX "chat_messages_thread_id_id_idx" ON "chat_messages"("thread_id", "id" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "chat_messages_sender_member_id_client_msg_id_key" ON "chat_messages"("sender_member_id", "client_msg_id");

-- CreateIndex
CREATE INDEX "chat_read_state_member_id_idx" ON "chat_read_state"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "agreed_terms_thread_id_version_key" ON "agreed_terms"("thread_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "offensive_terms_term_language_key" ON "offensive_terms"("term", "language");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_dedupe_key_key" ON "notifications"("dedupe_key");

-- CreateIndex
CREATE INDEX "notifications_member_id_created_at_idx" ON "notifications"("member_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_created_at_idx" ON "notifications"("created_at");

-- CreateIndex
CREATE INDEX "notification_deliveries_created_at_idx" ON "notification_deliveries"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notification_deliveries_notification_id_channel_key" ON "notification_deliveries"("notification_id", "channel");

-- CreateIndex
CREATE INDEX "reports_status_priority_created_at_idx" ON "reports"("status", "priority", "created_at");

-- CreateIndex
CREATE INDEX "reports_target_type_target_id_idx" ON "reports"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "reports_reporter_member_id_created_at_idx" ON "reports"("reporter_member_id", "created_at");

-- CreateIndex
CREATE INDEX "blocks_blocked_member_id_idx" ON "blocks"("blocked_member_id");

-- CreateIndex
CREATE INDEX "moderation_actions_target_type_target_id_idx" ON "moderation_actions"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_id_idx" ON "audit_logs"("entity_type", "entity_id", "id" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_actor_member_id_id_idx" ON "audit_logs"("actor_member_id", "id" DESC);

-- CreateIndex
CREATE INDEX "banners_placement_active_starts_at_idx" ON "banners"("placement", "active", "starts_at");

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_consents" ADD CONSTRAINT "member_consents_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_deletion_requests" ADD CONSTRAINT "account_deletion_requests_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_member_id_fkey" FOREIGN KEY ("owner_member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talent_profiles" ADD CONSTRAINT "talent_profiles_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talent_creator_details" ADD CONSTRAINT "talent_creator_details_talent_id_fkey" FOREIGN KEY ("talent_id") REFERENCES "talent_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_accounts" ADD CONSTRAINT "social_accounts_talent_id_fkey" FOREIGN KEY ("talent_id") REFERENCES "talent_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talent_casting_details" ADD CONSTRAINT "talent_casting_details_talent_id_fkey" FOREIGN KEY ("talent_id") REFERENCES "talent_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "talent_media" ADD CONSTRAINT "talent_media_talent_id_fkey" FOREIGN KEY ("talent_id") REFERENCES "talent_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_consents" ADD CONSTRAINT "guardian_consents_talent_id_fkey" FOREIGN KEY ("talent_id") REFERENCES "talent_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_submissions" ADD CONSTRAINT "kyc_submissions_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_profiles" ADD CONSTRAINT "company_profiles_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_verifications" ADD CONSTRAINT "company_verifications_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "company_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "company_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "wallets"("company_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "company_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_roles" ADD CONSTRAINT "listing_roles_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_media" ADD CONSTRAINT "listing_media_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "listing_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_talent_id_fkey" FOREIGN KEY ("talent_id") REFERENCES "talent_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_events" ADD CONSTRAINT "application_events_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "negotiations" ADD CONSTRAINT "negotiations_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shortlists" ADD CONSTRAINT "shortlists_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "company_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shortlist_items" ADD CONSTRAINT "shortlist_items_shortlist_id_fkey" FOREIGN KEY ("shortlist_id") REFERENCES "shortlists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "chat_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_read_state" ADD CONSTRAINT "chat_read_state_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "chat_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agreed_terms" ADD CONSTRAINT "agreed_terms_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "chat_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
