-- Company onboarding "Your work" and "Preferences" answers.
ALTER TABLE "company_profiles"
  ADD COLUMN "hiring_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "hiring_city_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
  ADD COLUMN "budget_range" VARCHAR(24),
  ADD COLUMN "language_codes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "verified_first" BOOLEAN NOT NULL DEFAULT true;
