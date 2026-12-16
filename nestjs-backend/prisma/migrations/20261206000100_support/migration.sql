CREATE TYPE "SupportCategory" AS ENUM ('ACCOUNT', 'PAYMENT', 'VERIFICATION', 'TECHNICAL', 'APPEAL', 'OTHER');
CREATE TYPE "SupportStatus" AS ENUM ('OPEN', 'WAITING_USER', 'RESOLVED');
CREATE TABLE "support_threads" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "category" "SupportCategory" NOT NULL,
  "subject" VARCHAR(120) NOT NULL,
  "status" "SupportStatus" NOT NULL DEFAULT 'OPEN',
  "priority" BOOLEAN NOT NULL DEFAULT false,
  "assigned_to" UUID,
  "unread_user" INTEGER NOT NULL DEFAULT 0,
  "unread_staff" INTEGER NOT NULL DEFAULT 0,
  "last_message_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_threads_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "support_threads_member_idx" ON "support_threads" ("member_id", "last_message_at" DESC, "id" DESC);
CREATE INDEX "support_threads_inbox_idx" ON "support_threads" ("status", "priority" DESC, "last_message_at" DESC, "id" DESC);
ALTER TABLE "support_threads" ADD CONSTRAINT "support_threads_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "Member" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "support_messages" (
  "id" BIGSERIAL NOT NULL,
  "thread_id" UUID NOT NULL,
  "sender_member_id" UUID,
  "from_staff" BOOLEAN NOT NULL,
  "body_enc" TEXT NOT NULL,
  "client_msg_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "support_messages_sender_member_id_client_msg_id_key" ON "support_messages" ("sender_member_id", "client_msg_id");
CREATE INDEX "support_messages_thread_idx" ON "support_messages" ("thread_id", "id" DESC);
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_thread_id_fkey"
  FOREIGN KEY ("thread_id") REFERENCES "support_threads" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
UPDATE "staff_roles" SET "sections" = array_append("sections", 'support')
  WHERE ("is_system" OR "name" IN ('Trust & Safety Lead', 'Support Moderator')) AND NOT 'support' = ANY("sections");
