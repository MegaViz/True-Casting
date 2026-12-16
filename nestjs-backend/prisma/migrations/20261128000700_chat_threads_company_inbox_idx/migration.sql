-- Inbox sort (updated_at DESC, id DESC) per member (performance plan B1.2).
CREATE INDEX CONCURRENTLY chat_threads_company_inbox_idx ON chat_threads (company_member_id, updated_at DESC, id DESC);
