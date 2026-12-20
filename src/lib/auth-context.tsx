"use client";

/**
 * Session owner (useAuth). Restores the session from the HttpOnly refresh
 * cookie through the BFF, exposes the company OTP flow, the staff password +
 * MFA flow and sign-out. The access token is held in memory only
 * (lib/bff-api-client); nothing sensitive is persisted in browser storage.
 *
 * Sessions are scoped to the active surface ("member" vs "staff") so a user
 * can stay signed into both the admin panel and a talent/company dashboard at
 * the same time in the same browser.
 */

import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { setRequestLocale } from "@/lib/api/client";
import type {
  PublicMember,
  SessionPayload,
  SignInResult,
} from "@/lib/api/types";
import {
  type SessionScope,
  sessionScopeForLocation,
} from "@/lib/auth/session-scope";
import {
  clearSession,
  getDeviceId,
  type NavHint,
  onRemoteSession,
  onSessionEnd,
  onTokenChange,
  readNavHint,
  refreshAccessToken,
  refreshOnVisibility,
  setSession,
  takeBootRefresh,
  writeNavHint,
} from "@/lib/bff-api-client";
import { authRequests, isMfaChallenge } from "@/services/auth";

export type AuthUser = PublicMember;

interface AuthContextValue {
  user: AuthUser | null;
  /** Non-PII routing hint available before the refresh call resolves on reloads. */
  navHint: NavHint | null;
  loading: boolean;
  isLoaded: boolean;
  isAuthenticated: boolean;
  /** Why the last session ended without a sign-out (e.g. STAFF_IDLE_TIMEOUT). */
  endReason: string | null;
  /** Stores a session returned by OTP verify, MFA verify, invite accept, … */
  applySession: (payload: SessionPayload) => AuthUser;
  /** Email/username + password; staff with MFA get a challenge back. */
  signInWithPassword: (
    identifier: string,
    password: string,
  ) => Promise<SignInResult>;
  verifyMfa: (input: {
    mfaToken: string;
    code?: string;
    recoveryCode?: string;
  }) => Promise<AuthUser>;
  /** Re-reads the member (after profile, locale or MFA changes). */
  reloadUser: () => Promise<AuthUser | null>;
  /** Local update after PATCH /me returned the new member. */
  setUser: (user: AuthUser) => void;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const pathname = usePathname() ?? "/";
  const scope = useMemo(
    () =>
      sessionScopeForLocation(
        pathname,
        typeof window !== "undefined" ? window.location.host : undefined,
      ),
    [pathname],
  );
  const previousScope = useRef<SessionScope>(scope);
  const [resolvedScope, setResolvedScope] = useState<SessionScope>(scope);
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [navHint, setNavHint] = useState<NavHint | null>(null);
  const [loading, setLoading] = useState(true);
  const [endReason, setEndReason] = useState<string | null>(null);

  const scopeSwitching = resolvedScope !== scope;
  const effectiveUser = scopeSwitching ? null : user;
  const effectiveNavHint = scopeSwitching ? null : navHint;
  const effectiveLoading = scopeSwitching ? true : loading;
  const effectiveEndReason = scopeSwitching ? null : endReason;

  const previousUserIdRef = useRef<string | null>(null);

  // Read cached routing hint before first paint (never during SSR) so cached
  // full-page navigations render the workspace shell without a splash wait.
  useLayoutEffect(() => {
    setNavHint(readNavHint(scope));
  }, [scope]);

  const setUser = useCallback(
    (next: AuthUser | null) => {
      const nextId = next?.id ?? null;
      if (previousUserIdRef.current && previousUserIdRef.current !== nextId) {
        queryClient.clear();
      }
      previousUserIdRef.current = nextId;
      setUserState(next);
      if (next) {
        writeNavHint(scope, next);
        setNavHint(readNavHint(scope));
      } else {
        setNavHint(readNavHint(scope));
      }
      if (next?.locale) setRequestLocale(next.locale);
    },
    [queryClient, scope],
  );

  const applySession = useCallback(
    (payload: SessionPayload) => {
      if (
        previousUserIdRef.current &&
        previousUserIdRef.current !== payload.user.id
      ) {
        queryClient.clear();
      }
      setSession(payload, scope);
      setResolvedScope(scope);
      setEndReason(null);
      setUser(payload.user);
      return payload.user;
    },
    [scope, setUser, queryClient],
  );

  // Restore the active surface's session from its HttpOnly refresh cookie.
  useEffect(() => {
    let cancelled = false;
    const scopeChanged = previousScope.current !== scope;
    previousScope.current = scope;
    if (scopeChanged) {
      setResolvedScope(scope);
      setLoading(true);
      setUserState(null);
      setNavHint(readNavHint(scope));
      setEndReason(null);
      queryClient.clear();
    }
    (
      takeBootRefresh(scope) ??
      refreshAccessToken({ skipIfAbsent: true, scope })
    )
      .then((payload) => {
        if (!cancelled) setUser(payload?.user ?? null);
      })
      .catch(() => {
        // Transient failure (offline, 5xx): stay signed out locally; the
        // guarded layouts offer a retry rather than discarding the cookie.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [scope, queryClient, setUser]);

  // Another same-scope tab signed out, or the refresh token was revoked server-side.
  useEffect(() => {
    const offEnd = onSessionEnd((reason) => {
      setEndReason(reason);
      setUserState(null);
      setNavHint(null);
      queryClient.clear();
    }, scope);
    const offToken = onTokenChange((token) => {
      if (!token) {
        setUserState(null);
        setNavHint(readNavHint(scope));
      }
    }, scope);
    // One refresh cookie per scope: another tab on the same surface replaces this tab's user.
    const offRemote = onRemoteSession((payload) => {
      setUserState((current) => {
        if (current && current.id !== payload.user.id) queryClient.clear();
        return payload.user;
      });
      setNavHint(readNavHint(scope));
    }, scope);
    return () => {
      offEnd();
      offToken();
      offRemote();
    };
  }, [scope, queryClient]);

  useEffect(() => {
    if (!effectiveUser) return;
    document.addEventListener("visibilitychange", refreshOnVisibility);
    return () =>
      document.removeEventListener("visibilitychange", refreshOnVisibility);
  }, [effectiveUser]);

  const signInWithPassword = useCallback(
    async (identifier: string, password: string) => {
      const result = await authRequests.signIn(
        identifier,
        password,
        getDeviceId(),
      );
      if (!isMfaChallenge(result)) applySession(result);
      return result;
    },
    [applySession],
  );

  const verifyMfa = useCallback(
    async (input: { mfaToken: string; code?: string; recoveryCode?: string }) =>
      applySession(
        await authRequests.verifyMfa({ ...input, deviceId: getDeviceId() }),
      ),
    [applySession],
  );

  const reloadUser = useCallback(async () => {
    const payload = await refreshAccessToken({ scope });
    setUser(payload?.user ?? null);
    return payload?.user ?? null;
  }, [scope, setUser]);

  const finishSignOut = useCallback(() => {
    clearSession({ broadcast: true, scope });
    setUserState(null);
    setNavHint(null);
    queryClient.clear();
  }, [scope, queryClient]);

  const signOut = useCallback(async () => {
    // Shared computers: a member sign-out forgets this browser's E2EE keys and history.
    if (scope === "member") {
      void import("@/lib/e2ee/web").then((m) => m.wipeWebE2ee());
    }
    try {
      await authRequests.signOut();
    } catch {
      // Best effort: local state is cleared regardless.
    } finally {
      finishSignOut();
    }
  }, [scope, finishSignOut]);

  const signOutEverywhere = useCallback(async () => {
    if (scope === "member") {
      void import("@/lib/e2ee/web").then((m) => m.wipeWebE2ee());
    }
    try {
      await authRequests.revokeAll();
    } finally {
      finishSignOut();
    }
  }, [scope, finishSignOut]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: effectiveUser,
      navHint: effectiveNavHint,
      loading: effectiveLoading,
      isLoaded: !effectiveLoading,
      isAuthenticated: effectiveUser !== null,
      endReason: effectiveEndReason,
      applySession,
      signInWithPassword,
      verifyMfa,
      reloadUser,
      setUser,
      signOut,
      signOutEverywhere,
    }),
    [
      effectiveUser,
      effectiveNavHint,
      effectiveLoading,
      effectiveEndReason,
      applySession,
      signInWithPassword,
      verifyMfa,
      reloadUser,
      setUser,
      signOut,
      signOutEverywhere,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
