import * as SecureStore from 'expo-secure-store';

const mockCreated: { id: string; encryptionKey?: string; encryptionType?: string }[] = [];
const mockLegacyClear = jest.fn();

jest.mock('react-native-mmkv', () => ({
  createMMKV: (config: { id: string; encryptionKey?: string; encryptionType?: string }) => {
    mockCreated.push(config);
    const data = new Map<string, string>(
      config.id === 'true-casting' ? [['pref.language', 'te']] : []
    );
    return {
      getString: (key: string) => data.get(key),
      set: (key: string, value: string) => data.set(key, value),
      remove: (key: string) => data.delete(key),
      getAllKeys: () => [...data.keys()],
      clearAll: config.id === 'true-casting' ? mockLegacyClear : () => data.clear(),
    };
  },
}));

describe('encrypted storage (MOB-01)', () => {
  it('uses an AES-256 store keyed from the secure store, and drops the plaintext one', () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('@/lib/storage');
    });
    const encrypted = mockCreated.find((c) => c.id === 'true-casting-v2');
    expect(encrypted?.encryptionType).toBe('AES-256');
    expect(encrypted?.encryptionKey).toMatch(/^[0-9a-f]{32}$/);
    expect(SecureStore.getItem('tc.mmkvKey')).toBe(encrypted?.encryptionKey);
    expect(mockLegacyClear).toHaveBeenCalledTimes(1);
  });

  it('reuses the key on the next launch and keeps device preferences', () => {
    const first = mockCreated.find((c) => c.id === 'true-casting-v2')?.encryptionKey;
    let storage: typeof import('@/lib/storage').storage | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      storage = require('@/lib/storage').storage;
    });
    expect(mockCreated.filter((c) => c.id === 'true-casting-v2').at(-1)?.encryptionKey).toBe(first);
    expect(storage?.getString('pref.language')).toBe('te');
  });

  it('falls back to memory storage silently in Expo Go and warns in custom binaries when MMKV is missing', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      jest.doMock('react-native-mmkv', () => {
        throw new Error('NitroModules missing');
      });

      jest.doMock('expo', () => ({ isRunningInExpoGo: () => true }));
      let expoGoStorage: typeof import('@/lib/storage').storage | undefined;
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        expoGoStorage = require('@/lib/storage').storage;
      });
      expoGoStorage?.set('k', 'v');
      expect(expoGoStorage?.getString('k')).toBe('v');
      expect(warnSpy).not.toHaveBeenCalled();

      jest.doMock('expo', () => ({ isRunningInExpoGo: () => false }));
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('@/lib/storage');
      });
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
