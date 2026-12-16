-- End-to-end encrypted chat (behind the e2ee_chat flag). Additive only.
CREATE TYPE "ChatEncryption" AS ENUM ('NONE', 'MLS');
CREATE TYPE "E2eeHandshakeKind" AS ENUM ('WELCOME', 'COMMIT');

ALTER TABLE "chat_threads"
  ADD COLUMN "encryption" "ChatEncryption" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "e2ee_group_id" VARCHAR(128),
  ADD COLUMN "e2ee_epoch" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "e2ee_enabled_at" TIMESTAMPTZ(3);

ALTER TABLE "chat_messages"
  ADD COLUMN "ciphertext" BYTEA,
  ADD COLUMN "epoch" BIGINT,
  ADD COLUMN "sender_device_id" UUID;

CREATE TABLE "e2ee_devices" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "device_id" VARCHAR(64) NOT NULL,
    "platform" VARCHAR(16) NOT NULL,
    "credential" BYTEA NOT NULL,
    "session_family" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(3),
    CONSTRAINT "e2ee_devices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "e2ee_devices_member_id_device_id_key" ON "e2ee_devices"("member_id", "device_id");
CREATE INDEX "e2ee_devices_member_id_revoked_at_idx" ON "e2ee_devices"("member_id", "revoked_at");

CREATE TABLE "e2ee_key_packages" (
    "id" UUID NOT NULL,
    "e2ee_device_id" UUID NOT NULL,
    "key_package" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimed_at" TIMESTAMPTZ(3),
    CONSTRAINT "e2ee_key_packages_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "e2ee_key_packages_e2ee_device_id_claimed_at_idx" ON "e2ee_key_packages"("e2ee_device_id", "claimed_at");
ALTER TABLE "e2ee_key_packages" ADD CONSTRAINT "e2ee_key_packages_e2ee_device_id_fkey" FOREIGN KEY ("e2ee_device_id") REFERENCES "e2ee_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "e2ee_handshakes" (
    "id" BIGSERIAL NOT NULL,
    "target_device_id" UUID NOT NULL,
    "thread_id" UUID NOT NULL,
    "kind" "E2eeHandshakeKind" NOT NULL,
    "epoch" BIGINT NOT NULL,
    "payload" BYTEA NOT NULL,
    "sender_device_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acked_at" TIMESTAMPTZ(3),
    CONSTRAINT "e2ee_handshakes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "e2ee_handshakes_target_device_id_acked_at_id_idx" ON "e2ee_handshakes"("target_device_id", "acked_at", "id");
CREATE INDEX "e2ee_handshakes_created_at_idx" ON "e2ee_handshakes"("created_at");

CREATE TABLE "e2ee_backups" (
    "member_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "blob" BYTEA NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "e2ee_backups_pkey" PRIMARY KEY ("member_id")
);

-- Reports on encrypted chat carry the messages the reporter decrypted (server-encrypted at rest).
ALTER TABLE "reports" ADD COLUMN "evidence_enc" TEXT;
