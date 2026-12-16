-- Admin member list keyset pagination and "today" counts (performance plan B1.6).
CREATE INDEX CONCURRENTLY members_created_idx ON "Member" ("createdAt" DESC, id DESC);
