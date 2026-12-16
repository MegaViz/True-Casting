CREATE INDEX "social_accounts_engagement_idx" ON "social_accounts" ("talent_id", "engagement_rate");
CREATE INDEX "talent_casting_skills_gin" ON "talent_casting_details" USING GIN ("skills");
