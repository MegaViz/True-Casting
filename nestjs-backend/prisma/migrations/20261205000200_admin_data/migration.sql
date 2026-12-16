ALTER TABLE "Member" ADD COLUMN "staff_phone" VARCHAR(16);
CREATE TABLE "company_representative_ids" (
  "id" UUID NOT NULL,
  "company_id" UUID NOT NULL,
  "doc_type" "KycDocType" NOT NULL,
  "id_last4" VARCHAR(4) NOT NULL,
  "doc_media_id" UUID NOT NULL,
  "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
  "reason" TEXT,
  "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_by" UUID,
  "reviewed_at" TIMESTAMPTZ(3),
  "documents_purged_at" TIMESTAMPTZ(3),
  CONSTRAINT "company_representative_ids_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "company_rep_ids_doc_type_chk" CHECK ("doc_type" IN ('AADHAAR', 'PAN')),
  CONSTRAINT "company_rep_ids_reason_chk" CHECK ("status" <> 'REJECTED' OR "reason" IS NOT NULL)
);
CREATE UNIQUE INDEX "company_rep_ids_one_open" ON "company_representative_ids" ("company_id") WHERE "status" = 'PENDING';
CREATE INDEX "company_rep_ids_company_idx" ON "company_representative_ids" ("company_id", "submitted_at");
CREATE INDEX "company_rep_ids_status_idx" ON "company_representative_ids" ("status", "submitted_at");
ALTER TABLE "company_representative_ids" ADD CONSTRAINT "company_representative_ids_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "company_profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
