import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ApiError } from '@/api/errors';
import { ErrorState } from '@/components/ui/States';
import { colors } from '@/theme';

const fallbackError = new ApiError(500, { code: 'INTERNAL_ERROR' });

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <ErrorState error={fallbackError} onRetry={() => void retry()} style={{ flex: 1 }} />
    </GestureHandlerRootView>
  );
}
