"use client";

import type { ShowToastInput, ToastOptions } from "@/lib/toast/types";
import { useToastStore } from "@/store/toast-store";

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
