-- Stored unread counter (performance plan B2.4); backfilled from the existing messages.
ALTER TABLE chat_read_state ADD COLUMN unread_count integer NOT NULL DEFAULT 0;

UPDATE chat_read_state r
   SET unread_count = (
     SELECT count(*)::int FROM chat_messages m
      WHERE m.thread_id = r.thread_id
        AND m.id > r.last_read_message_id
        AND m.sender_member_id IS DISTINCT FROM r.member_id);
