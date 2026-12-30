/**
 * App side of E2EE (docs/adr/0008-chat-e2ee.md): one device per install.
 * Keys, group state and decrypted history live in a separate MMKV instance
 * encrypted with AES-256 under a random key kept in the iOS Keychain /
 * Android Keystore (expo-secure-store). Hermes has no WebCrypto: randomness
 * comes from expo-crypto and the noble-backed subtle shim covers the rest.
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { nobleCryptoProvider } from 'ts-mls';

import { api } from '@/api/client';

import { type DecryptFailure, type E2eeApi, E2eeEngine, type E2eeStore } from '@truecasting/shared/e2ee/engine';
import { installSubtleShim } from '@truecasting/shared/e2ee/subtle-shim';

const KEY_NAME = 'tc.e2ee.storeKey';

function ensureCrypto() {
  const g = globalThis as { crypto?: { getRandomValues?: unknown } };
  if (!g.crypto) Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
  const c = (globalThis as unknown as { crypto: Record<string, unknown> }).crypto;
  if (typeof c.getRandomValues !== 'function')
    c.getRandomValues = <T extends ArrayBufferView>(array: T) =>
      Crypto.getRandomValues(array as unknown as Uint8Array) as unknown as T;
  installSubtleShim();
}

function storeKey(): string {
  const existing = SecureStore.getItem(KEY_NAME);
  if (existing) return existing;
  const created = Array.from(Crypto.getRandomBytes(16), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
  SecureStore.setItem(KEY_NAME, created, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
  return created;
}

interface Mmkv {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): unknown;
  getAllKeys(): string[];
  clearAll(): void;
}

class MmkvStore implements E2eeStore {
  private mmkv?: Mmkv;

  private open(): Mmkv {
    if (!this.mmkv) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
      this.mmkv = createMMKV({
        id: 'true-casting-e2ee',
        encryptionKey: storeKey(),
        encryptionType: 'AES-256',
      }) as unknown as Mmkv;
    }
    return this.mmkv;
  }

  async get(key: string) {
    return this.open().getString(key) ?? null;
  }
  async set(key: string, value: string) {
    this.open().set(key, value);
  }
  async delete(key: string) {
    this.open().remove(key);
  }
  async keys(prefix: string) {
    return this.open()
      .getAllKeys()
      .filter((k) => k.startsWith(prefix));
  }
  async clear() {
    this.open().clearAll();
  }
}

const seg = encodeURIComponent;

export const mobileE2eeApi: E2eeApi = {
  registerDevice: (deviceId, body) => api.put(`/e2ee/devices/${seg(deviceId)}`, body),
  uploadKeyPackages: (deviceId, keyPackages) =>
    api.post(`/e2ee/devices/${seg(deviceId)}/key-packages`, { keyPackages }),
  keyPackageCount: (deviceId) => api.get(`/e2ee/devices/${seg(deviceId)}/key-packages/count`),
  claim: (threadId, deviceIds) => api.post('/e2ee/key-packages/claim', { threadId, deviceIds }),
  threadDevices: (threadId) => api.get(`/e2ee/threads/${seg(threadId)}/devices`),
  commit: (threadId, body) => api.post(`/e2ee/threads/${seg(threadId)}/commits`, body),
  inbox: (deviceId, after) => api.get('/e2ee/inbox', { query: { deviceId, after } }),
  ack: (deviceId, upToId) => api.post('/e2ee/inbox/ack', { deviceId, upToId }),
  putBackup: (version, blob) => api.put('/e2ee/backup', { version, blob }),
  getBackup: () => api.get('/e2ee/backup'),
  telemetry: (reasonCode: DecryptFailure) => api.post('/e2ee/telemetry', { reasonCode }),
};

let engine: E2eeEngine | null = null;
let started: Promise<boolean> | null = null;

export function mobileE2ee(): E2eeEngine {
  if (!engine) {
    ensureCrypto();
    engine = new E2eeEngine({
      store: new MmkvStore(),
      api: mobileE2eeApi,
      platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
      provider: nobleCryptoProvider,
      // A fresh id with every new key pair: peers then see a new device and add it.
      newDeviceId: () => `app-${Crypto.randomUUID()}`,
    });
  }
  return engine;
}

/** Starts the device once per session; true when E2EE is usable on this install. */
export function ensureMobileE2ee(memberId: string): Promise<boolean> {
  started ??= mobileE2ee()
    .start(memberId)
    .then(() => true)
    .catch(() => {
      started = null;
      return false;
    });
  return started;
}

/** Sign-out: forget this install's keys and decrypted history. */
export async function wipeMobileE2ee(): Promise<void> {
  started = null;
  if (engine) await engine.wipe().catch(() => undefined);
}
