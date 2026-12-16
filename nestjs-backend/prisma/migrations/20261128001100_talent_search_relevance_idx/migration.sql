-- Default relevance sort and keyset of talent search (performance plan B2.5).
CREATE INDEX CONCURRENTLY talent_search_relevance_idx ON talent_profiles
  (((completeness * 1e10 + followers_total)::double precision) DESC, id DESC)
  WHERE visibility = 'VISIBLE';
