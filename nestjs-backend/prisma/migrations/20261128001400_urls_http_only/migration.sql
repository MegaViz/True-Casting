-- The API now accepts only http(s) URLs for these fields; clear values stored before that (e.g. javascript:, data:).
UPDATE company_profiles SET website = NULL WHERE website IS NOT NULL AND website !~* '^https?://';
UPDATE social_accounts SET profile_url = NULL WHERE profile_url IS NOT NULL AND profile_url !~* '^https?://';
