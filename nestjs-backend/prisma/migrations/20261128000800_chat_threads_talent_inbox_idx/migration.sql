CREATE INDEX CONCURRENTLY chat_threads_talent_inbox_idx ON chat_threads (talent_member_id, updated_at DESC, id DESC);
