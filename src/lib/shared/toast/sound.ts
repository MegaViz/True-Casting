"use client";

/**
 * Smooth, subtle Web Audio API chime for success toasts.
 * Uses a single lazily-created AudioContext unlocked on first user interaction
 * so async API callbacks play reliably without external audio assets or CSP issues.
 */

type AudioContextCtor = typeof AudioContext;

let sharedCtx: AudioContext | null = null;
let lastPlayedAt = 0;
const MIN_COOLDOWN_MS = 120;

function getAudioContextConstructor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function getOrCreateContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

/**
 * Unlocks/resumes the shared AudioContext during a direct user gesture
 * (pointerdown / keydown) so subsequent async mutation toasts can chime cleanly.
 */
export function primeToastAudio(): void {
  const ctx = getOrCreateContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
}

function scheduleTone(
  ctx: AudioContext,
  destination: AudioNode,
  options: {
    freq: number;
    startTime: number;
    duration: number;
    peakGain: number;
    type?: OscillatorType;
  },
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = options.type ?? "sine";
  osc.frequency.setValueAtTime(options.freq, options.startTime);

  gain.gain.setValueAtTime(0.0001, options.startTime);
  gain.gain.linearRampToValueAtTime(
    options.peakGain,
    options.startTime + 0.014,
  );
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    options.startTime + options.duration,
  );

  osc.connect(gain);
  gain.connect(destination);

  osc.start(options.startTime);
  osc.stop(options.startTime + options.duration + 0.02);
}

/**
 * Plays a soft, warm ascending two-note chime (E5 -> B5 with subtle octave shimmer).
 * Never throws in SSR, tests, or autoplay-restricted contexts.
 */
export function playSuccessToastSound(): void {
  if (typeof window === "undefined") return;
  const nowMs = Date.now();
  if (nowMs - lastPlayedAt < MIN_COOLDOWN_MS) return;

  const ctx = getOrCreateContext();
  if (!ctx) return;

  const trigger = () => {
    if (ctx.state !== "running") return;
    lastPlayedAt = Date.now();

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2400, ctx.currentTime);
    filter.Q.setValueAtTime(0.7, ctx.currentTime);
    filter.connect(ctx.destination);

    const t0 = ctx.currentTime + 0.005;
    // Soft E5 warm fundamental + subtle triangle body
    scheduleTone(ctx, filter, {
      freq: 659.25,
      startTime: t0,
      duration: 0.19,
      peakGain: 0.065,
      type: "sine",
    });
    scheduleTone(ctx, filter, {
      freq: 659.25,
      startTime: t0,
      duration: 0.14,
      peakGain: 0.018,
      type: "triangle",
    });

    // Smooth ascending perfect fifth (B5) + gentle E6 air shimmer
    scheduleTone(ctx, filter, {
      freq: 987.77,
      startTime: t0 + 0.065,
      duration: 0.28,
      peakGain: 0.072,
      type: "sine",
    });
    scheduleTone(ctx, filter, {
      freq: 1318.51,
      startTime: t0 + 0.075,
      duration: 0.22,
      peakGain: 0.014,
      type: "sine",
    });
  };

  if (ctx.state === "suspended") {
    void ctx
      .resume()
      .then(trigger)
      .catch(() => undefined);
    return;
  }

  trigger();
}

export function __resetToastAudioForTest(): void {
  sharedCtx = null;
  lastPlayedAt = 0;
}
