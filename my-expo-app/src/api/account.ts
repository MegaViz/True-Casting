/** Shared member endpoints: auth (OTP), /me, config, catalog, notifications, safety. */
import { type InfiniteData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useSession } from '@/auth/session';
import { saveWithWhatsappConsent } from '@/features/settings/whatsappConsent';
import { api, seg } from '@/api/client';
import { useCursorList } from '@/api/hooks';
import { keys } from '@/api/keys';
import {
  appConfigSchema,
  meSchema,
  parseContract,
  sessionSchema,
  signInSchema,
} from '@/api/schemas';
import type {
  AccountType,
  AppNotification,
  Catalog,
  DeviceSession,
  Items,
  Locale,
  MediaView,
  NotificationPreference,
  OtpRequestResult,
  Page,
  PublicMember,
  Report,
  ReportReason,
  ReportTargetType,
  SecurityOverview,
} from '@/api/types';

// ─── Auth ───────────────────────────────────────────────────────────────────

export const otp = {
  request: (phone: string, deviceId: string, accountType?: AccountType) =>
    api.post<OtpRequestResult>(
      '/auth/otp/request',
      { phone, deviceId, ...(accountType ? { accountType } : {}) },
      { auth: false }
    ),
  verify: (input: {
    phone: string;
    code: string;
    deviceId: string;
    accountType?: AccountType;
    intent?: 'SIGNUP' | 'SIGNIN';
    consents?: { termsVersion: string; privacyVersion: string };
  }) =>
    api
      .post<unknown>('/auth/otp/verify', input, { auth: false })
      .then((data) => parseContract(signInSchema, data)),
};

export function useGoogleConfig() {
  return useQuery({
    queryKey: keys.authConfig,
    queryFn: () =>
      api.get<{ googleLogin: boolean; googleWebClientId: string | null }>('/auth/config', {
        auth: false,
      }),
    staleTime: 60_000,
  });
}

export const googleSignIn = (input: {
  idToken: string;
  deviceId: string;
  accountType?: AccountType;
  consents?: { termsVersion: string; privacyVersion: string };
}) =>
  api
    .post<unknown>('/auth/google', input, { auth: false })
    .then((data) => parseContract(signInSchema, data));

// ─── Config and catalog ─────────────────────────────────────────────────────

export function useAppConfig() {
  return useQuery({
    queryKey: keys.appConfig,
    queryFn: () =>
      api
        .get<unknown>('/public/app-config', { auth: false })
        .then((data) => parseContract(appConfigSchema, data)),
    staleTime: 60_000,
  });
}

export function useCatalog() {
  const { i18n } = useTranslation();
  const locale = i18n.language;
  return useQuery({
    queryKey: keys.catalog(locale),
    queryFn: () => api.get<Catalog>('/public/catalog', { auth: false, query: { locale } }),
    staleTime: 10 * 60_000,
  });
}

/** Lookup helpers for rendering catalog codes. */
export function catalogLookups(catalog: Catalog | undefined) {
  const map = (rows: { code: string; label: string }[] | undefined) =>
    new Map((rows ?? []).map((row) => [row.code, row.label]));
  const categories = map(catalog?.categories);
  const languages = map(catalog?.languages);
  const niches = map(catalog?.niches);
  const interests = map(catalog?.interests);
  const scene = map(catalog?.sceneComfortOptions);
  const bodyTypes = map(catalog?.bodyTypes);
  const cities = new Map((catalog?.cities ?? []).map((city) => [city.id, city.label]));
  const label = (lookup: Map<string, string>) => (code: string) => lookup.get(code) ?? code;
  return {
    category: label(categories),
    language: label(languages),
    niche: label(niches),
    interest: label(interests),
    scene: label(scene),
    bodyType: label(bodyTypes),
    city: (id: number | null | undefined) =>
      id === null || id === undefined ? '' : (cities.get(id) ?? ''),
  };
}

export type CatalogLookups = ReturnType<typeof catalogLookups>;

export function disclosureVersion(catalog: Catalog | undefined, code: string): number {
  return catalog?.disclosures.find((d) => d.code === code)?.version ?? 1;
}

// ─── Me ─────────────────────────────────────────────────────────────────────

export function useMe(enabled = true) {
  return useQuery({
    queryKey: keys.me,
    queryFn: () => api.get<unknown>('/me').then((data) => parseContract(meSchema, data)),
    enabled,
  });
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  const setUser = useSession((s) => s.setUser);
  return useMutation({
    mutationFn: (input: {
      firstName?: string;
      lastName?: string;
      locale?: Locale;
      chatActivityVisible?: boolean;
    }) => api.patch<{ user: PublicMember }>('/me', input),
    onSuccess: ({ user }) => {
      setUser(user);
      void queryClient.invalidateQueries({ queryKey: keys.me });
    },
  });
}

export function useSessions() {
  return useQuery({
    queryKey: keys.sessions,
    queryFn: () => api.get<Items<DeviceSession>>('/me/sessions'),
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (family: string) => api.delete<void>(`/me/sessions/${seg(family)}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.sessions }),
    meta: { successToast: 'Device signed out' },
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: keys.notificationPreferences,
    queryFn: () => api.get<Items<NotificationPreference>>('/me/notification-preferences'),
  });
}

export function useSaveNotificationPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: NotificationPreference[]) =>
      saveWithWhatsappConsent(
        queryClient.getQueryData<Items<NotificationPreference>>(keys.notificationPreferences)
          ?.items ?? [],
        items,
        (next) =>
          api.put<Items<NotificationPreference>>('/me/notification-preferences', { items: next })
      ),
    onSuccess: (data) => queryClient.setQueryData(keys.notificationPreferences, data),
  });
}

export function useRequestDeletion() {
  return useMutation({
    mutationFn: (
      proof: { otpCode: string } | { googleIdToken: string } | { password: string } | object
    ) => api.post<{ scheduledFor: string }>('/me/deletion', proof),
  });
}

export function useCancelDeletion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete<{ cancelled: true }>('/me/deletion'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.me }),
    meta: { successToast: 'Account deletion cancelled' },
  });
}

export function useRequestExport() {
  return useMutation({
    mutationFn: () => api.post<{ queued: true }>('/me/export'),
    meta: { successToast: 'Export requested. We will email you a download link.' },
  });
}

// ─── Media ──────────────────────────────────────────────────────────────────

/** Owner view of an uploaded asset (10-minute URL for private media). */
export function useMedia(id: string | null | undefined) {
  return useQuery({
    queryKey: ['media', id ?? ''],
    queryFn: () => api.get<MediaView>(`/media/${seg(id ?? '')}`),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });
}

// ─── Notifications ──────────────────────────────────────────────────────────

export function useNotifications(enabled = true) {
  return useCursorList<AppNotification>(
    keys.notifications.list,
    (cursor) => api.get<Page<AppNotification>>('/notifications', { query: { cursor, limit: 20 } }),
    { enabled }
  );
}

export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: keys.notifications.unread,
    queryFn: () => api.get<{ notifications: number }>('/notifications/unread-count'),
    enabled,
    staleTime: 60_000,
  });
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { ids: string[] } | { all: true }) =>
      api.post<{ updated: number }>('/notifications/read', input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: keys.notifications.all });
      const prevList = queryClient.getQueryData<
        InfiniteData<Page<AppNotification>, string | undefined>
      >(keys.notifications.list);
      const prevUnread = queryClient.getQueryData<{ notifications: number }>(
        keys.notifications.unread
      );
      const idSet = 'ids' in input ? new Set(input.ids) : null;
      let markedCount = 0;
      if (prevList) {
        queryClient.setQueryData<InfiniteData<Page<AppNotification>, string | undefined>>(
          keys.notifications.list,
          {
            ...prevList,
            pages: prevList.pages.map((page) => ({
              ...page,
              items: page.items.map((item) => {
                if (!item.read && (idSet === null || idSet.has(item.id))) {
                  markedCount += 1;
                  return { ...item, read: true };
                }
                return item;
              }),
            })),
          }
        );
      }
      if (prevUnread) {
        queryClient.setQueryData(keys.notifications.unread, {
          notifications:
            idSet === null
              ? 0
              : Math.max(0, prevUnread.notifications - (markedCount || idSet.size)),
        });
      }
      return { prevList, prevUnread };
    },
    onError: (_error: unknown, _input: unknown, context) => {
      if (!context) return;
      if (context.prevList !== undefined) {
        queryClient.setQueryData(keys.notifications.list, context.prevList);
      }
      if (context.prevUnread !== undefined) {
        queryClient.setQueryData(keys.notifications.unread, context.prevUnread);
      }
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: keys.notifications.all }),
    meta: { suppressErrorToast: true },
  });
}

// ─── Safety ─────────────────────────────────────────────────────────────────

export function useCreateReport() {
  return useMutation({
    mutationFn: (input: {
      targetType: ReportTargetType;
      targetId: string;
      reason: ReportReason;
      details?: string;
      /** Encrypted chat: messages this device decrypted (Q-X4). */
      evidence?: { messageId: string; text: string }[];
    }) => api.post<Report>('/reports', input),
    meta: { successToast: 'Report sent. Our safety team will review it.' },
  });
}

export function useBlocks() {
  return useQuery({
    queryKey: keys.blocks,
    queryFn: () => api.get<Items<{ memberId: string; blockedAt: string }>>('/blocks'),
  });
}

export function useBlockMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) =>
      api.post<{ memberId: string; blocked: true }>('/blocks', { memberId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.blocks });
      void queryClient.invalidateQueries({ queryKey: keys.chat.threads });
    },
    meta: { successToast: 'Blocked. They can no longer contact you.' },
  });
}

export function useUnblockMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => api.delete<void>(`/blocks/${seg(memberId)}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.blocks }),
    meta: { successToast: 'Unblocked' },
  });
}

// ─── Sign-in with email, second factor, forgot password, security ──────────

export const emailAuth = {
  signIn: (identifier: string, password: string, deviceId: string) =>
    api
      .post<unknown>('/auth/sign-in', { identifier, password, deviceId }, { auth: false })
      .then((data) => parseContract(signInSchema, data)),
  /** Same answer for every address. The reset itself finishes on the web page opened from the email. */
  requestReset: (email: string) =>
    api.post<void>('/auth/request-password-reset', { email }, { auth: false }),
};

export const mfaAuth = {
  verify: (input: { mfaToken: string; deviceId: string; code?: string; recoveryCode?: string }) =>
    api
      .post<unknown>('/auth/mfa/verify', input, { auth: false })
      .then((data) => parseContract(sessionSchema, data)),
  sendEmail: (mfaToken: string) =>
    api.post<{ resendAfter: number; emailHint: string }>(
      '/auth/mfa/email/send',
      { mfaToken },
      { auth: false }
    ),
};

export const security = {
  overview: () => api.get<SecurityOverview>('/auth/security'),
  reauth: (input: {
    password?: string;
    smsCode?: string;
    googleIdToken?: string;
    code?: string;
    recoveryCode?: string;
  }) => api.post<{ reauthFresh: true }>('/auth/reauth', input),
  reauthEmailCode: () =>
    api.post<{ expiresIn: number; resendAfter: number; emailHint: string }>(
      '/auth/reauth/email-code'
    ),
  totpSetup: () => api.post<{ secret: string; otpauthUri: string }>('/auth/mfa/totp/setup'),
  totpConfirm: (code: string) =>
    api.post<{ recoveryCodes: string[] }>('/auth/mfa/totp/confirm', { code }),
  emailSetup: () =>
    api.post<{ emailHint: string; resendAfter: number; expiresIn: number }>(
      '/auth/mfa/email/setup'
    ),
  emailConfirm: (code: string) =>
    api.post<{ recoveryCodes: string[] }>('/auth/mfa/email/confirm', { code }),
  newRecoveryCodes: () => api.post<{ recoveryCodes: string[] }>('/auth/mfa/recovery-codes'),
  disable: () => api.post<{ method: null }>('/auth/mfa/disable'),
  changeEmail: (newEmail: string) =>
    api.post<{ expiresIn: number }>('/auth/email/change', { newEmail }),
  confirmEmail: (code: string) => api.post<{ email: string }>('/auth/email/confirm', { code }),
};

export function useSecurity() {
  return useQuery({ queryKey: keys.security, queryFn: () => security.overview() });
}
