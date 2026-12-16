"use client";

import { useToastStore } from "@/lib/shared/stores/toast-store";
import type { ShowToastInput, ToastOptions } from "@/lib/shared/toast/types";

export function showToast(input: ShowToastInput) {
  return useToastStore.getState().enqueueToast(input);
}

export function dismissToast(id: string) {
  useToastStore.getState().dismissToast(id);
}

export function showErrorToast(error: unknown, options?: ToastOptions) {
  return showToast({
    type: "error",
    payload: { error },
    options,
  });
}

export function showWarningToast(error: unknown, options?: ToastOptions) {
  return showToast({
    type: "warning",
    payload: { error },
    options,
  });
}

export function showSuccessToast(message: string, options?: ToastOptions) {
  return showToast({
    type: "success",
    payload: message,
    options,
  });
}
