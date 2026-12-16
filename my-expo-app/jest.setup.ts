import React from 'react';
import { View } from 'react-native';

const mockReact = React;
const mockView = View;

function mockSharedValue<T>(initial: T) {
  let current = initial;
  return {
    get value() {
      return current;
    },
    set value(next: T) {
      current = next;
    },
    get: () => current,
    set: (next: T | ((prev: T) => T)) => {
      current = typeof next === 'function' ? (next as (prev: T) => T)(current) : next;
    },
  };
}

function mockAnimatedStyle(fn: () => Record<string, unknown>) {
  return fn();
}

function mockWithTiming<T>(toValue: T, _cfg?: unknown, cb?: (finished: boolean) => void) {
  cb?.(true);
  return toValue;
}

function mockWithSequence<T>(...anims: T[]) {
  return anims[anims.length - 1];
}

function mockInterpolateColor(_val: number, _input: number[], output: string[]) {
  return output[0];
}

function mockIdentity<T>(v: T) {
  return v;
}

function mockWithDelay<T>(_delay: number, anim: T) {
  return anim;
}

function mockAnimatedComponent<P extends object>(Comp: React.ComponentType<P>) {
  return Comp;
}

/* Test doubles for native modules (Keychain, crypto, config, animations). */
const mockSecureStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
  getItem: jest.fn((key: string) => mockSecureStore.get(key) ?? null),
  setItem: jest.fn((key: string, value: string) => {
    mockSecureStore.set(key, value);
  }),
  getItemAsync: jest.fn(async (key: string) => mockSecureStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStore.delete(key);
  }),
}));

let mockUuid = 0;
jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, (_, i) => (i * 37 + 11) % 256),
  randomUUID: () => {
    mockUuid += 1;
    return `00000000-0000-4000-8000-${String(mockUuid).padStart(12, '0')}`;
  },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      version: '1.0.0',
      extra: { appEnv: 'development', apiUrl: 'https://api.test', appLinkDomain: 'truecasting.in' },
    },
  },
}));

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const data = new Map<string, string | number | boolean>();
    return {
      getString: (key: string) => {
        const value = data.get(key);
        return typeof value === 'string' ? value : undefined;
      },
      set: (key: string, value: string | number | boolean) => {
        data.set(key, value);
      },
      remove: (key: string) => data.delete(key),
      getAllKeys: () => [...data.keys()],
      clearAll: () => data.clear(),
    };
  },
}));

jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: {
    open: jest.fn(),
    dismiss: jest.fn(),
  },
}));

jest.mock('react-native-reanimated', () => {
  const layoutBuilder = () => {
    const b: Record<string, unknown> = {};
    const self = () => b;
    for (const k of ['duration', 'delay', 'springify', 'damping', 'stiffness', 'mass']) {
      b[k] = self;
    }
    return b;
  };
  return {
    __esModule: true,
    default: {
      View: mockView,
      createAnimatedComponent: mockAnimatedComponent,
    },
    Easing: {
      bezier: () => mockIdentity,
      inOut: () => mockIdentity,
      out: () => mockIdentity,
      in: () => mockIdentity,
      ease: mockIdentity,
    },
    FadeIn: layoutBuilder(),
    FadeInDown: layoutBuilder(),
    FadeInUp: layoutBuilder(),
    FadeOutUp: layoutBuilder(),
    LinearTransition: layoutBuilder(),
    useReducedMotion: () => true,
    useSharedValue: mockSharedValue,
    useAnimatedStyle: mockAnimatedStyle,
    withTiming: mockWithTiming,
    withSpring: mockIdentity,
    withDelay: mockWithDelay,
    withRepeat: mockIdentity,
    withSequence: mockWithSequence,
    interpolateColor: mockInterpolateColor,
    runOnJS: mockIdentity,
  };
});

jest.mock('react-native-gesture-handler', () => {
  const noopChain = () => {
    const chain: Record<string, unknown> = {};
    const self = () => chain;
    for (const k of [
      'onStart',
      'onUpdate',
      'onEnd',
      'onFinalize',
      'activeOffsetY',
      'failOffsetX',
      'enabled',
    ]) {
      chain[k] = self;
    }
    return chain;
  };
  return {
    GestureHandlerRootView: ({
      children,
      ...props
    }: { children?: React.ReactNode } & Record<string, unknown>) =>
      mockReact.createElement(mockView, props, children),
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    Gesture: {
      Pan: noopChain,
      Tap: noopChain,
    },
  };
});

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({
    children,
    ...props
  }: { children?: React.ReactNode } & Record<string, unknown>) =>
    mockReact.createElement(mockView, props, children),
}));
