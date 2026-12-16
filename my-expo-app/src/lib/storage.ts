/**
 * Fast key-value storage for the query cache, preferences and upload resume
 * state. Tokens live in the secure store (src/auth/tokens.ts). The MMKV file is
 * AES-256 encrypted with a random key kept in Keychain/Keystore (this device
 * only), and Android backups are off (app.config.ts), so the cached profile and
 * chat list never leave the device in readable form.
 *
 * MMKV needs the NitroModules native module. A binary built without it (Expo Go,
 * or a development build older than the MMKV dependency) would crash the app at
 * import time, so we fall back to a non-persistent in-memory store instead.
 */
import { isRunningInExpoGo } from 'expo';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

export interface KeyValueStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): unknown;
  getAllKeys(): string[];
}

function createMemoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getString: (key) => data.get(key),
    set: (key, value) => {
      data.set(key, value);
    },
    remove: (key) => data.delete(key),
    getAllKeys: () => [...data.keys()],
  };
}

/** Keys that survive sign-out (device-level preferences). */
export const DEVICE_KEYS = new Set(['pref.language', 'pref.languageChosen']);

const KEY_NAME = 'tc.mmkvKey';

/** 32 hex chars = 32 bytes, the AES-256 key length MMKV expects; created once per install. */
function encryptionKey(): string {
  const existing = SecureStore.getItem(KEY_NAME);
  if (existing) return existing;
  const created = Array.from(Crypto.getRandomBytes(16), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  SecureStore.setItem(KEY_NAME, created, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
  return created;
}

function createStore(): KeyValueStore {
  try {
    // Lazy require: importing react-native-mmkv throws when NitroModules is missing.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    const store = createMMKV({
      id: 'true-casting-v2',
      encryptionKey: encryptionKey(),
      encryptionType: 'AES-256',
    });
    // The old plaintext store was only a cache: keep the device preferences, delete the rest.
    const legacy = createMMKV({ id: 'true-casting' });
    for (const key of DEVICE_KEYS) {
      const value = legacy.getString(key);
      if (value !== undefined && store.getString(key) === undefined) store.set(key, value);
    }
    legacy.clearAll();
    return store;
  } catch (error) {
    // Expo Go never bundles NitroModules/MMKV; only warn when a custom binary is missing it.
    if (__DEV__ && !isRunningInExpoGo()) {
      console.warn(
        'MMKV is unavailable in this binary (rebuild the development build with `npx expo run:android`). Using in-memory storage; data will not persist.',
        error instanceof Error ? error.message.split('\n')[0] : error
      );
    }
    return createMemoryStore();
  }
}

export const storage = createStore();

export const prefs = {
  getString: (key: string) => storage.getString(key) ?? null,
  setString: (key: string, value: string) => storage.set(key, value),
  getJson<T>(key: string): T | null {
    const raw = storage.getString(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  setJson: (key: string, value: unknown) => storage.set(key, JSON.stringify(value)),
  remove: (key: string) => {
    storage.remove(key);
  },
};

/** Clears everything tied to the signed-in member (cache, uploads, filters). */
export function clearMemberStorage() {
  for (const key of storage.getAllKeys()) {
    if (!DEVICE_KEYS.has(key)) storage.remove(key);
  }
}
