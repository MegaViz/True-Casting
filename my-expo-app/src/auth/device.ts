import * as Crypto from 'expo-crypto';

import { secure } from '@/auth/secure';

const KEY = 'tc.deviceId';
let cached: string | null = null;

/** Stable per-install id (sent as X-Device-Id and used for device registration). */
export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  const stored = await secure.get(KEY);
  if (stored) {
    cached = stored;
    return stored;
  }
  const created = Crypto.randomUUID();
  await secure.set(KEY, created);
  cached = created;
  return created;
}

export function cachedDeviceId(): string | null {
  return cached;
}
