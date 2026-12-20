import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { useToastStore } from "@/lib/shared/stores/toast-store";
import {
  __resetToastAudioForTest,
  playSuccessToastSound,
  primeToastAudio,
} from "@/lib/shared/toast/sound";
import {
  dismissToast,
  showErrorToast,
  showSuccessToast,
} from "@/lib/shared/toast/toast-api";

describe("toast store and API", () => {
  beforeEach(() => {
    useToastStore.getState().clearToasts();
  });

  it("enables sound by default on success toasts and disables it on others", () => {
    showSuccessToast("Profile saved");
    showErrorToast("Something failed");

    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(2);
    expect(toasts[0]?.type).toBe("success");
    expect(toasts[0]?.sound).toBe(true);
    expect(toasts[1]?.type).toBe("error");
    expect(toasts[1]?.sound).toBe(false);
  });

  it("allows disabling sound explicitly on a success toast", () => {
    const id = showSuccessToast("Silent save", { sound: false });
    const toast = useToastStore.getState().toasts.find((t) => t.id === id);
    expect(toast?.sound).toBe(false);

    dismissToast(id);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});

describe("toast sound", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    __resetToastAudioForTest();
  });

  it("no-ops safely when window is unavailable", () => {
    // Node Jest environment has no window by default.
    expect(() => primeToastAudio()).not.toThrow();
    expect(() => playSuccessToastSound()).not.toThrow();
  });

  it("plays a smooth chime when AudioContext is running and respects cooldown", () => {
    const oscillators: Array<{ start: jest.Mock; stop: jest.Mock }> = [];
    const resume = jest.fn(async () => undefined);
    const mockCtx = {
      state: "running",
      currentTime: 1,
      destination: {},
      resume,
      createBiquadFilter: () => ({
        type: "lowpass",
        frequency: { setValueAtTime: jest.fn() },
        Q: { setValueAtTime: jest.fn() },
        connect: jest.fn(),
      }),
      createOscillator: () => {
        const osc = {
          type: "sine",
          frequency: { setValueAtTime: jest.fn() },
          connect: jest.fn(),
          start: jest.fn(),
          stop: jest.fn(),
        };
        oscillators.push(osc);
        return osc;
      },
      createGain: () => ({
        gain: {
          setValueAtTime: jest.fn(),
          linearRampToValueAtTime: jest.fn(),
          exponentialRampToValueAtTime: jest.fn(),
        },
        connect: jest.fn(),
      }),
    };

    Object.defineProperty(globalThis, "window", {
      value: { AudioContext: jest.fn(() => mockCtx) },
      configurable: true,
      writable: true,
    });

    try {
      primeToastAudio();
      playSuccessToastSound();
      expect(oscillators.length).toBe(4);
      for (const osc of oscillators) {
        expect(osc.start).toHaveBeenCalledTimes(1);
        expect(osc.stop).toHaveBeenCalledTimes(1);
      }

      // Calling immediately again should be throttled by cooldown.
      playSuccessToastSound();
      expect(oscillators.length).toBe(4);
    } finally {
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });
});
