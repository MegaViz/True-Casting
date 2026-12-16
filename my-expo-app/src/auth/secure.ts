import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Keychain / Keystore access. The web preview (development only) has no secure
 * store, so values stay in memory there and never touch localStorage.
 */
const memory = new Map<string, string>();
const native = Platform.OS !== 'web';

export const secure = {
  async get(key: string): Promise<string | null> {
    if (!native) return memory.get(key) ?? null;
    return SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (!native) {
      memory.set(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  },
  async remove(key: string): Promise<void> {
    if (!native) {
      memory.delete(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};
