/** Member account: /me, onboarding, sessions, preferences, deletion, export. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, seg } from "@/lib/api/client";
import { keys } from "@/lib/api/keys";
import type {
  DeviceSession,
  Items,
  Locale,
  MediaView,
  MeResponse,
  NotificationPreference,
  OnboardingStatus,
  PublicMember,
} from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";

export function useMe(enabled = true) {
  return useQuery({
    queryKey: keys.me,
    queryFn: () => api.get<MeResponse>("/me"),
    enabled,
    staleTime: 60_000,
  });
}

/** Owner view of an uploaded asset (10-minute URL for private media). */
export function useMedia(id: string | null | undefined) {
  return useQuery({
    queryKey: keys.media(id ?? ""),
    queryFn: () => api.get<MediaView>(`/media/${seg(id ?? "")}`),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });
}

export function useOnboarding(enabled = true) {
  return useQuery({
    queryKey: keys.onboarding,
    queryFn: () => api.get<OnboardingStatus>("/me/onboarding"),
    enabled,
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      api.post<unknown>("/auth/change-password", input),
    meta: { successToast: "Password updated" },
  });
}

export const accountRequests = {
  updateMe: (input: {
    firstName?: string;
    lastName?: string;
    locale?: Locale;
    chatActivityVisible?: boolean;
  }) => api.patch<{ user: PublicMember }>("/me", input),
};

export function useUpdateMe() {
  const queryClient = useQueryClient();
  const { setUser } = useAuth();
  return useMutation({
    mutationFn: accountRequests.updateMe,
    onSuccess: ({ user }) => {
      setUser(user);
      queryClient.invalidateQueries({ queryKey: keys.me });
    },
    meta: { successToast: "Saved" },
  });
}

export function useSessions() {
  return useQuery({
    queryKey: keys.sessions,
    queryFn: () => api.get<Items<DeviceSession>>("/me/sessions"),
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (family: string) =>
      api.delete<void>(`/me/sessions/${seg(family)}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.sessions }),
    meta: { successToast: "Device signed out" },
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: keys.notificationPreferences,
    queryFn: () =>
      api.get<Items<NotificationPreference>>("/me/notification-preferences"),
  });
}

export function useSaveNotificationPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: NotificationPreference[]) =>
      api.put<Items<NotificationPreference>>("/me/notification-preferences", {
        items,
      }),
    onSuccess: (data) =>
      queryClient.setQueryData(keys.notificationPreferences, data),
    meta: { successToast: "Notification preferences saved" },
  });
}

/** Records or withdraws a consent (WhatsApp opt-in, marketing). */
export function useRecordConsent() {
  return useMutation({
    mutationFn: (input: {
      kind: "WHATSAPP_OPT_IN" | "MARKETING";
      granted: boolean;
    }) => api.post<unknown>("/me/consents", { ...input, version: "1" }),
    meta: { suppressErrorToast: true },
  });
}

export function useRequestDeletion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      otpCode?: string;
      password?: string;
      /** For an account whose only sign-in is Google. */
      googleIdToken?: string;
    }) => api.post<{ scheduledFor: string }>("/me/deletion", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.me }),
    meta: { successToast: "Account deletion scheduled" },
  });
}

export function useCancelDeletion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete<{ cancelled: true }>("/me/deletion"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.me }),
    meta: { successToast: "Account deletion cancelled" },
  });
}

export function useRequestExport() {
  return useMutation({
    mutationFn: () => api.post<{ queued: true }>("/me/export"),
    meta: {
      successToast: "Export requested. We will email you a download link.",
    },
  });
}
