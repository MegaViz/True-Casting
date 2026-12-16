-- Mobile Figma asks only for a business proof; the GSTIN is optional.
ALTER TABLE "company_verifications" ALTER COLUMN "gstin" DROP NOT NULL;
