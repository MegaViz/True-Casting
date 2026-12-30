import { secure } from '@/auth/secure';

/**
 * Access token in memory only; refresh token in the secure store
 * Refresh token storage in SecureStore.
 */
const REFRESH_KEY = 'tc.refreshToken';

let accessToken: string | null = null;
let accessExpiresAt = 0;
const listeners = new Set<(token: string | null) => void>();

export const tokens = {
  getAccess: () => accessToken,
  accessExpiresAt: () => accessExpiresAt,
  setAccess(token: string | null, expiresInSeconds = 0) {
    accessToken = token;
    accessExpiresAt = token ? Date.now() + expiresInSeconds * 1000 : 0;
    for (const listener of listeners) listener(token);
  },
  /** Called with every new access token (the socket re-authenticates with it). */
  onAccessChange(listener: (token: string | null) => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getRefresh: () => secure.get(REFRESH_KEY),
  setRefresh: (token: string) => secure.set(REFRESH_KEY, token),
  async clear() {
    tokens.setAccess(null);
    await secure.remove(REFRESH_KEY);
  },
};
