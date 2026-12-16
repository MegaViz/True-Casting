import { Platform } from 'react-native';

const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

export function googleClientId(
  config: { googleLogin: boolean; googleWebClientId: string | null } | undefined
) {
  if (!config?.googleLogin) return null;
  if (Platform.OS !== 'android' && !(Platform.OS === 'ios' && iosClientId)) return null;
  return process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || config.googleWebClientId;
}

export async function requestGoogleToken(webClientId: string) {
  const { GoogleSignin, isSuccessResponse } =
    await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId, iosClientId });
  if (Platform.OS === 'android') await GoogleSignin.hasPlayServices();
  const result = await GoogleSignin.signIn();
  return isSuccessResponse(result) ? result.data.idToken : null;
}

export function freshGoogleToken(pending: { token: string; at: number } | null, now = Date.now()) {
  return pending && now - pending.at < 4 * 60_000 ? pending.token : null;
}
