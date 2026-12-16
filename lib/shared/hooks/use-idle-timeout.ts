"use client";

/**
 * Calls `onIdle` after `timeoutMs` without user activity in any tab of this
 * origin (activity is shared through a BroadcastChannel). Matches the API's
 * 30-minute staff idle timeout so the UI signs out before requests fail.
 */
import { useEffect, useRef } from "react";

const EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

export function useIdleTimeout(
  timeoutMs: number,
  onIdle: () => void,
  enabled = true,
) {
  const callback = useRef(onIdle);
  useEffect(() => {
    callback.current = onIdle;
  }, [onIdle]);

  useEffect(() => {
    if (!enabled) return;
    let lastActivity = Date.now();
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("tc-staff-activity")
        : null;
    let lastBroadcast = 0;
    const touch = () => {
      lastActivity = Date.now();
      if (lastActivity - lastBroadcast > 30_000) {
        lastBroadcast = lastActivity;
        channel?.postMessage(lastActivity);
      }
    };
    if (channel)
      channel.onmessage = (event: MessageEvent<number>) => {
        if (typeof event.data === "number")
          lastActivity = Math.max(lastActivity, event.data);
      };
    for (const name of EVENTS)
      window.addEventListener(name, touch, { passive: true });
    const timer = setInterval(() => {
      if (Date.now() - lastActivity >= timeoutMs) callback.current();
    }, 15_000);
    return () => {
      clearInterval(timer);
      for (const name of EVENTS) window.removeEventListener(name, touch);
      channel?.close();
    };
  }, [timeoutMs, enabled]);
}
