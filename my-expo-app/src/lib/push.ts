/**
 * Push notifications: built and switched off (docs/plans/PHASE_3_MOBILE.md
 * §5.10). With EXPO_PUBLIC_PUSH_ENABLED=true (after FCM/APNs credentials and
 * the backend push adapter exist) the app asks for permission, sends the
 * device token with `PUT /me/devices/:deviceId`, and opens the notification's
 * deep link on tap. Until then nothing here runs and no prompt is shown.
 */
import { isRunningInExpoGo } from 'expo';
import * as Device from 'expo-device';
import type * as NotificationsModule from 'expo-notifications';
import { Platform } from 'react-native';

import { registerDevice } from '@/auth/session';
import { env } from '@/config/env';

export const pushEnabled = () => env.pushEnabled && Device.isDevice && !isRunningInExpoGo();

function getNotifications(): typeof NotificationsModule {
  // Lazy require: importing expo-notifications emits Expo Go warnings at module load.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications') as typeof NotificationsModule;
}

/** Asks once (after sign-in) and registers the token. Returns whether push is on. */
export async function enablePush(): Promise<boolean> {
  if (!pushEnabled()) return false;
  const Notifications = getNotifications();
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Updates',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const status = current.granted
    ? current.status
    : (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return false;
  // Native FCM / APNs token: the backend push adapter sends through them directly.
  const token = await Notifications.getDevicePushTokenAsync().catch(() => null);
  if (!token?.data) return false;
  await registerDevice(String(token.data));
  return true;
}

/** Calls `onOpen` with the deep link of a tapped notification. */
export function listenForNotificationTaps(onOpen: (deepLink: string) => void) {
  if (!pushEnabled()) return () => {};
  const Notifications = getNotifications();
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: true,
    }),
  });
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const link = response.notification.request.content.data?.deepLink;
    if (typeof link === 'string') onOpen(link);
  });
  return () => sub.remove();
}
