CREATE INDEX CONCURRENTLY applications_created_brin ON applications USING brin (created_at);
