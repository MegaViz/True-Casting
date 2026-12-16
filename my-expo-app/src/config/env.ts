import Constants from 'expo-constants';

/** Build-profile configuration from app.config.ts `extra` (never secrets). */
interface Extra {
  appEnv: 'development' | 'preview' | 'production';
  apiUrl: string;
  appLinkDomain: string | null;
  iosAppStoreId: string | null;
  pushEnabled: boolean;
}

const extra = (Constants.expoConfig?.extra ?? {}) as Partial<Extra>;

const apiUrl = (extra.apiUrl ?? 'http://localhost:5003').replace(/\/+$/, '');

export const env = {
  appEnv: extra.appEnv ?? 'development',
  apiUrl,
  /** REST base. */
  apiBase: `${apiUrl}/api/v1`,
  /** Socket.io namespace URL (path /socket.io). */
  socketUrl: `${apiUrl}/chat`,
  appLinkDomain: extra.appLinkDomain ?? null,
  iosAppStoreId: extra.iosAppStoreId ?? null,
  pushEnabled: extra.pushEnabled ?? false,
  appVersion: Constants.expoConfig?.version ?? '1.0.0',
} as const;
