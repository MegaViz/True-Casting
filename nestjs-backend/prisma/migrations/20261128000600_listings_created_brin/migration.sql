CREATE INDEX CONCURRENTLY listings_created_brin ON listings USING brin (created_at);
