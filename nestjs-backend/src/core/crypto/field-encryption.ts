/**
 * Field-level encryption (AES-256-GCM) with a key ring.
 *
 *   ENCRYPTION_KEYS="v2:<base64 32 bytes>,v1:<base64 32 bytes>"   (newest first)
 *
 * Ciphertext format: `<keyId>:<iv b64>:<tag b64>:<data b64>`. New values use
 * the first key; any listed key decrypts, so rotation is "add a new key in
 * front, re-encrypt in the background, then drop the old key".
 */
import crypto from "node:crypto";
import { envConfig } from "../../config/env.validation";

interface KeyEntry {
  id: string;
  key: Buffer;
}

function parseKeyRing(raw: string): KeyEntry[] {
  const entries = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const separator = part.indexOf(":");
      const id = part.slice(0, separator);
      const key = Buffer.from(part.slice(separator + 1), "base64");
      if (
        separator < 1 ||
        !/^[A-Za-z0-9]{1,16}$/.test(id) ||
        key.length !== 32
      ) {
        throw new Error(
          "ENCRYPTION_KEYS entries must look like v1:<base64 of 32 random bytes>",
        );
      }
      return { id, key };
    });
  if (entries.length === 0) throw new Error("ENCRYPTION_KEYS is empty");
  if (new Set(entries.map((e) => e.id)).size !== entries.length) {
    throw new Error("ENCRYPTION_KEYS contains duplicate key ids");
  }
  return entries;
}

const ring = parseKeyRing(envConfig.ENCRYPTION_KEYS);
const byId = new Map(ring.map((entry) => [entry.id, entry.key]));

export const currentKeyId = (): string => ring[0]!.id;

export function encryptField(plaintext: string): string {
  const { id, key } = ring[0]!;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    id,
    iv.toString("base64"),
    tag.toString("base64"),
    data.toString("base64"),
  ].join(":");
}

export function decryptField(ciphertext: string): string {
  const [id, iv, tag, data] = ciphertext.split(":");
  const key = id ? byId.get(id) : undefined;
  if (!key || !iv || !tag || data === undefined) {
    throw new Error(
      "Unreadable ciphertext (unknown key id or malformed value)",
    );
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

/** True when the value was encrypted with an older key and should be rotated. */
export const needsReencryption = (ciphertext: string): boolean =>
  !ciphertext.startsWith(`${currentKeyId()}:`);
