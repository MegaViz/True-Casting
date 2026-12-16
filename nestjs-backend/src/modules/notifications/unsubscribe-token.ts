/**
 * Email unsubscribe tokens (Q-E5): `<payload>.<sig>`, payload =
 * base64url("memberId.category"), sig = HMAC-SHA256 under a key derived from
 * JWT_ACCESS_SECRET with its own label. They do not expire (mail clients keep
 * old messages); they can only switch one email category off.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NotificationCategory } from "@prisma/client";
import { envConfig } from "../../config/env.validation";

const key = () =>
  createHmac("sha256", envConfig.JWT_ACCESS_SECRET)
    .update("email-unsubscribe:v1")
    .digest();

const sign = (payload: string) =>
  createHmac("sha256", key()).update(payload).digest("base64url");

export function unsubscribeToken(
  memberId: string,
  category: NotificationCategory,
): string {
  const payload = Buffer.from(`${memberId}.${category}`).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyUnsubscribeToken(
  token: string,
): { memberId: string; category: NotificationCategory } | null {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given))
    return null;
  const [memberId, category] = Buffer.from(payload, "base64url")
    .toString("utf8")
    .split(".");
  if (!memberId || !category) return null;
  return { memberId, category: category as NotificationCategory };
}
