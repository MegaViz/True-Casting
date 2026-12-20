/**
 * Session owner (docs/plans/PHASE_3_MOBILE.md §5.1): restores the session on
 * start, keeps the access token fresh (refresh 1 minute before expiry),
 * registers the device, and clears every store on sign-out.
 */
import { Platform } from 'react-native';
import { create } from 'zustand';

import { api, refreshSession, registerSessionHandlers, storeSession } from '@/api/client';
import { errorMessage, isApiError, ApiError } from '@/api/errors';
import { queryClient } from '@/api/queryClient';
import type { PublicMember, SessionPayload } from '@/api/types';
import { env } from '@/config/env';
import i18n from '@/i18n';
import { clearMemberStorage, prefs } from '@/lib/storage';
import { getDeviceId } from '@/auth/device';
import { tokens } from '@/auth/tokens';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: Status;
  user: PublicMember | null;
  /** Shown once on the welcome screen after a forced sign-out. */
  endedMessage: string | null;
  /** True while running on cached data because the server could not be reached. */
  offline: boolean;
  setUser: (user: PublicMember) => void;
  clearEndedMessage: () => void;
}

const USER_KEY = 'session.user';

export const useSession = create<SessionState>((set) => ({
  status: 'loading',
  user: null,
  endedMessage: null,
  offline: false,
  setUser: (user) => {
    prefs.setJson(USER_KEY, user);
    set({ user });
  },
  clearEndedMessage: () => set({ endedMessage: null }),
}));

let refreshTimer: ReturnType<typeof setTimeout> | null = null;
const signOutHandlers = new Set<() => void>();

/** Realtime and push register their teardown here (avoids import cycles). */
export function onSignOut(handler: () => void) {
  signOutHandlers.add(handler);
  return () => {
    signOutHandlers.delete(handler);
  };
}

function scheduleRefresh(expiresInSeconds: number) {
  if (refreshTimer) clearTimeout(refreshTimer);
  const delay = Math.max((expiresInSeconds - 60) * 1000, 10_000);
  refreshTimer = setTimeout(() => {
    void refreshSession().catch(() => {
      // Offline: the next request retries through the mutex.
    });
  }, delay);
}

function applySession(payload: SessionPayload) {
  prefs.setJson(USER_KEY, payload.user);
  useSession.setState({ status: 'signedIn', user: payload.user, offline: false });
  scheduleRefresh(payload.expiresIn);
}

async function wipeLocal(message: string | null) {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
  for (const handler of signOutHandlers) handler();
  await tokens.clear();
  queryClient.clear();
  clearMemberStorage();
  useSession.setState({ status: 'signedOut', user: null, endedMessage: message, offline: false });
}

registerSessionHandlers({
  onSession: applySession,
  onSessionEnd: (code) => {
    void wipeLocal(errorMessage(new ApiError(401, { code })));
  },
});

/** Registers this install (platform, version, locale; push token when enabled). */
export async function registerDevice(pushToken?: string | null) {
  const deviceId = await getDeviceId();
  const platform = Platform.OS === 'ios' ? 'IOS' : Platform.OS === 'android' ? 'ANDROID' : 'WEB';
  await api
    .put(`/me/devices/${encodeURIComponent(deviceId)}`, {
      platform,
      appVersion: env.appVersion,
      locale: i18n.language,
      ...(pushToken !== undefined ? { pushToken } : {}),
    })
    .catch(() => {
      // Best effort: retried on the next start.
    });
}

/**
 * App start. With a refresh token and a cached member the app opens from the
 * cache at once and refreshes in the background (a 401 signs out as before);
 * without the cache it waits for the refresh, as the member is unknown.
 */
export async function bootstrapSession() {
  await getDeviceId();
  if (!(await tokens.getRefresh())) {
    useSession.setState({ status: 'signedOut', user: null });
    return;
  }
  const cached = prefs.getJson<PublicMember>(USER_KEY);
  if (cached) useSession.setState({ status: 'signedIn', user: cached, offline: false });
  const refreshed = refreshOnStart(cached);
  if (!cached) await refreshed;
}

async function refreshOnStart(cached: PublicMember | null) {
  try {
    const payload = await refreshSession();
    if (!payload) {
      if (useSession.getState().status === 'loading')
        useSession.setState({ status: 'signedOut', user: null });
      return;
    }
    void registerDevice();
  } catch (error) {
    // Network failure: stay on cached data; requests retry the refresh.
    if (cached && isApiError(error) && (error.status === 0 || error.status >= 500)) {
      useSession.setState({ status: 'signedIn', user: cached, offline: true });
    } else {
      useSession.setState({ status: 'signedOut', user: null });
    }
  }
}

/** After OTP verify. */
export async function completeSignIn(payload: SessionPayload) {
  await storeSession(payload);
  void registerDevice();
}

/** Sign out of this device (revokes the refresh family on the server). */
export async function signOut(message: string | null = null) {
  const refreshToken = await tokens.getRefresh();
  if (refreshToken) {
    await api.post('/auth/sign-out', { refreshToken }, { auth: false }).catch(() => {});
  }
  await wipeLocal(message);
}

/** Local sign-out without a server call (account deleted, session revoked). */
export function endSessionLocally(message: string | null) {
  return wipeLocal(message);
}
