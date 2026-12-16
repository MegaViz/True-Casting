-- Admin search over username/email/phone/first name; email is citext, so the index is on email::text.
CREATE INDEX CONCURRENTLY members_search_trgm ON "Member"
  USING gin (username gin_trgm_ops, (email::text) gin_trgm_ops, phone_e164 gin_trgm_ops, "firstName" gin_trgm_ops);
