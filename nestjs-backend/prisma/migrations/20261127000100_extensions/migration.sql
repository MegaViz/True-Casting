-- Postgres extensions used by the schema (docs/BACKEND_ARCHITECTURE.md §3.1).
-- pg_stat_statements also needs shared_preload_libraries in postgresql.conf;
-- creating the extension is harmless without it.
SET lock_timeout = '5s';

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gin;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
