"use client";

/**
 * @fileoverview Global Zustand toast notification store: manages toast stack, bounded visible window, and custom action buttons.
 */

import { create } from "zustand";
import {
  DEFAULT_TOAST_DURATION,
  ERROR_TOAST_DURATION,
  MAX_VISIBLE_TOASTS,
  SUCCESS_TOAST_DURATION,
} from "@/lib/shared/toast/constants";
import type { ShowToastInput, ToastRecord } from "@/lib/shared/toast/types";

interface ToastState {
  toasts: ToastRecord[];
  enqueueToast: (input: ShowToastInput & { id?: string }) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

function createToastId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `toast_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  enqueueToast: (input) => {
    const id = input.id ?? createToastId();
    const defaultDuration =
      input.type === "success" || input.type === "info"
        ? SUCCESS_TOAST_DURATION
        : input.type === "error"
          ? ERROR_TOAST_DURATION
          : DEFAULT_TOAST_DURATION;
    const duration = input.options?.duration ?? defaultDuration;
    const dismissible = input.options?.dismissible ?? true;
    const title = input.options?.title ?? "";
    const description = input.options?.description ?? "";
    const actions = input.options?.actions ?? [];
    const metadata = input.options?.metadata;
    const sound = input.options?.sound ?? input.type === "success";

    set((state) => ({
      toasts: [
        ...state.toasts,
        {
          id,
          type: input.type,
          payload: input.payload,
          duration,
          dismissible,
          title,
          description,
          actions,
          metadata,
          sound,
          createdAt: Date.now(),
        },
      ].slice(-MAX_VISIBLE_TOASTS),
    }));

    return id;
  },
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    })),
  clearToasts: () => set({ toasts: [] }),
}));
