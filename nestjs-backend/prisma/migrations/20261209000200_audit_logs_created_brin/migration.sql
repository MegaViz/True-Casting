CREATE INDEX CONCURRENTLY audit_logs_created_brin ON audit_logs USING brin (created_at);
