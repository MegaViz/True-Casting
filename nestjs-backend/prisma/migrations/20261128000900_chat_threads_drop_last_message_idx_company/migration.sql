-- Replaced by the inbox indexes above; nothing orders by last_message_at.
DROP INDEX CONCURRENTLY IF EXISTS chat_threads_company_member_id_last_message_at_idx;
