-- Chat delivery receipts and the member's activity-visibility choice (additive).
ALTER TABLE "chat_read_state" ADD COLUMN "last_delivered_message_id" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "Member" ADD COLUMN "chat_activity_visible" BOOLEAN;
