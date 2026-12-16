"use client";

import * as ToastPrimitives from "@radix-ui/react-toast";
import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useRef } from "react";
import { ToastItem } from "@/components/toast/toast-item";
import { ToastViewport } from "@/components/toast/toast-viewport";
import { useToastStore } from "@/lib/shared/stores/toast-store";
import { SERVER_TOAST_COOKIE } from "@/lib/shared/toast/constants";
import {
  playSuccessToastSound,
  primeToastAudio,
} from "@/lib/shared/toast/sound";
import { showToast } from "@/lib/shared/toast/toast-api";
import type { ShowToastInput } from "@/lib/shared/toast/types";

function readCookie(name: string) {
  if (typeof document === "undefined") {
    return "";
  }
  const prefixed = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const entry = part.trim();
    if (entry.startsWith(prefixed)) {
      return entry.slice(prefixed.length);
    }
  }
  return "";
}

function clearCookie(name: string) {
  document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
}

function parseServerToasts(raw: string) {
  if (!raw) {
    return [];
  }

  try {
    const decoded = decodeURIComponent(raw);
    const parsed = JSON.parse(decoded);
    return Array.isArray(parsed) ? (parsed as ShowToastInput[]) : [];
  } catch {
    return [];
  }
}

export function ToastProvider() {
  const toasts = useToastStore((state) => state.toasts);
  const lastCookieValueRef = useRef<string>("");
  const seenToastIdsRef = useRef<Set<string>>(new Set());

  const flushServerToasts = useCallback(() => {
    const cookieValue = readCookie(SERVER_TOAST_COOKIE);
    if (!cookieValue || cookieValue === lastCookieValueRef.current) {
      return;
    }

    lastCookieValueRef.current = cookieValue;
    const queuedToasts = parseServerToasts(cookieValue);

    for (const toast of queuedToasts) {
      showToast(toast);
    }

    clearCookie(SERVER_TOAST_COOKIE);
  }, []);

  useEffect(() => {
    const unlock = () => primeToastAudio();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    let shouldPlaySuccess = false;
    for (const toast of toasts) {
      if (!seenToastIdsRef.current.has(toast.id)) {
        seenToastIdsRef.current.add(toast.id);
        if (toast.type === "success" && toast.sound !== false) {
          shouldPlaySuccess = true;
        }
      }
    }
    if (shouldPlaySuccess) {
      playSuccessToastSound();
    }
  }, [toasts]);

  useEffect(() => {
    flushServerToasts();

    const interval = window.setInterval(flushServerToasts, 1000);
    window.addEventListener("focus", flushServerToasts);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", flushServerToasts);
    };
  }, [flushServerToasts]);

  return (
    <ToastPrimitives.Provider swipeDirection="right">
      <AnimatePresence>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} />
        ))}
      </AnimatePresence>
      <ToastViewport />
    </ToastPrimitives.Provider>
  );
}
