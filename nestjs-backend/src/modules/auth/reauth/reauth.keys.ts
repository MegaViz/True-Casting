/**
 * Re-authentication proof (4.6): `reauth:{sid}` holds `sessionVersion:authVersion`
 * at the time the member proved themselves, for 10 minutes. It dies with the
 * session and whenever either version changes. A missing key means "not proven"
 * (Redis may evict keys, T6).
 */
import type { RedisService } from "../../../core/redis/redis.service";

export const REAUTH_TTL_SECONDS = 600;

export const reauthKey = (redis: RedisService, sid: string): string =>
  redis.key("reauth", sid);

export const reauthValue = (sessionVersion: number, authVersion: number) =>
  `${sessionVersion}:${authVersion}`;

export async function markReauthed(
  redis: RedisService,
  sid: string,
  sessionVersion: number,
  authVersion: number,
): Promise<void> {
  // A completed sign-in counts as proof; failing to record it only asks for the proof again later.
  await redis.cache
    .set(
      reauthKey(redis, sid),
      reauthValue(sessionVersion, authVersion),
      "EX",
      REAUTH_TTL_SECONDS,
    )
    .catch(() => undefined);
}

export async function isReauthFresh(
  redis: RedisService,
  user: { sid: string; sessionVersion: number; authVersion: number },
): Promise<boolean> {
  try {
    return (
      (await redis.cache.get(reauthKey(redis, user.sid))) ===
      reauthValue(user.sessionVersion, user.authVersion)
    );
  } catch {
    return false;
  }
}
