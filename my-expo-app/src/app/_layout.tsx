import '@/i18n';

import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { router, Stack, usePathname, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { setStatusBarStyle, StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setRequestLocale } from '@/api/client';
import { useAppConfig, useMe } from '@/api/account';
import { queryClient, queryPersister, shouldPersistQuery } from '@/api/queryClient';
import { bootstrapSession, useSession } from '@/auth/session';
import { AccountStatusBanner } from '@/components/layout/AccountStatusBanner';
import { OfflineBanner } from '@/components/layout/OfflineBanner';
import { env } from '@/config/env';
import { takePendingListing } from '@/features/listings/utils/pendingLink';
import { enablePush, listenForNotificationTaps } from '@/lib/push';
import { routeForDeepLink } from '@/lib/deepLinks';
import { areaOf, guardRedirect } from '@/navigation/guard';
import { startRealtime, stopRealtime } from '@/realtime/socket';
import { ToastProvider } from '@/components/layout/ToastProvider';
import { colors, fontAssets } from '@/theme';
import { pruneUploadResumeState } from '@/upload/uploader';

export { ErrorBoundary } from '@/components/layout/RouteErrorBoundary';

void SplashScreen.preventAutoHideAsync();

// TanStack Query follows the device connectivity (paused mutations, refetch on reconnect).
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(state.isConnected !== false))
);

export const unstable_settings = { anchor: 'index' };

const DARK_STATUS_BAR_PATHS = new Set(['/sign-in', '/sign-up']);

function Gate({ onStatusBarDark }: { onStatusBarDark: (dark: boolean) => void }) {
  const segments = useSegments();
  const path = usePathname();
  const status = useSession((s) => s.status);
  const signedIn = status === 'signedIn';
  const config = useAppConfig();
  const me = useMe(signedIn);
  const { i18n } = useTranslation();
  const lastTarget = useRef<string | null>(null);

  useEffect(() => {
    const dark = DARK_STATUS_BAR_PATHS.has(path);
    onStatusBarDark(dark);
    setStatusBarStyle(dark ? 'light' : 'dark', true);
  }, [onStatusBarDark, path]);

  useEffect(() => {
    setRequestLocale(i18n.language);
  }, [i18n.language]);

  // Server locale wins once signed in (language chosen on another device).
  const serverLocale = me.data?.user.locale;
  useEffect(() => {
    if (serverLocale && serverLocale !== i18n.language) void i18n.changeLanguage(serverLocale);
  }, [i18n, serverLocale]);

  useEffect(() => {
    if (!signedIn) return;
    startRealtime();
    // No-op until push is switched on for the build (EXPO_PUBLIC_PUSH_ENABLED).
    void enablePush();
    const stopTaps = listenForNotificationTaps((link) =>
      router.push(routeForDeepLink(link, useSession.getState().user?.accountType ?? null))
    );
    return () => {
      stopTaps();
      stopRealtime();
    };
  }, [signedIn]);

  const area = areaOf(segments as string[]);
  const target = guardRedirect({
    area,
    path,
    status,
    me: me.data,
    config: config.data,
    platform: Platform.OS,
    appVersion: env.appVersion,
  });

  useEffect(() => {
    if (target && target !== path && lastTarget.current !== `${path}->${target}`) {
      lastTarget.current = `${path}->${target}`;
      router.replace(target);
    }
  }, [path, target]);

  // A listing opened from an app link before sign-in opens once the talent reaches home.
  const done = me.data?.onboarding.step === 'DONE' && me.data.user.accountType === 'TALENT';
  useEffect(() => {
    if (!done || path !== '/home') return;
    const pending = takePendingListing();
    if (pending) router.push(`/listing/${pending}`);
  }, [done, path]);

  const ready = status !== 'loading' && (!signedIn || me.data !== undefined || me.isError);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  return null;
}

export default function RootLayout() {
  // Always pass fontAssets: synchronous no-op when embedded natively via expo-font plugin,
  // and loads the TTFs at runtime on dev clients / Expo Go when native assets aren't prebuilt.
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [booted, setBooted] = useState(false);
  const [darkStatusBar, setDarkStatusBar] = useState(false);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
    pruneUploadResumeState();
    void bootstrapSession().finally(() => setBooted(true));
  }, []);

  if ((!fontsLoaded && !fontError) || !booted) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{
            persister: queryPersister,
            maxAge: 24 * 60 * 60 * 1000,
            buster: env.appVersion,
            dehydrateOptions: {
              shouldDehydrateQuery: (query) =>
                query.state.status === 'success' && shouldPersistQuery(query.queryKey, false),
            },
          }}>
          <ToastProvider>
            <Gate onStatusBarDark={setDarkStatusBar} />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
                animation: 'slide_from_right',
              }}>
              <Stack.Screen name="index" options={{ animation: 'fade' }} />
              <Stack.Screen name="(public)" options={{ animation: 'fade' }} />
              <Stack.Screen name="(talent)" options={{ animation: 'fade' }} />
              <Stack.Screen
                name="(system)"
                options={{ animation: 'fade', gestureEnabled: false }}
              />
            </Stack>
            <OfflineBanner />
            <AccountStatusBanner />
            <StatusBar style={darkStatusBar ? 'light' : 'dark'} animated />
          </ToastProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
