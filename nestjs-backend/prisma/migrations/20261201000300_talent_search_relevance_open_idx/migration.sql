-- Default relevance sort of talent search: people open to opportunities first.
-- The expression must stay identical to TalentSearchService.sortSql.
CREATE INDEX CONCURRENTLY talent_search_relevance_open_idx ON talent_profiles
  (((completeness * 1e10 + followers_total + CASE WHEN open_to_opportunities THEN 5e11 ELSE 0 END)::double precision) DESC, id DESC)
  WHERE visibility = 'VISIBLE';
