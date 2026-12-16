import { create } from 'zustand';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastState {
  current: { id: number; message: string; tone: ToastTone } | null;
  show: (message: string, tone?: ToastTone) => void;
  hide: () => void;
}

let seq = 0;

/** Global toast queue: usable from React and from the query/mutation cache. */
export const useToastStore = create<ToastState>((set) => ({
  current: null,
  show: (message, tone = 'success') => {
    seq += 1;
    set({ current: { id: seq, message, tone } });
  },
  hide: () => set({ current: null }),
}));

export const toast = {
  success: (message: string) => useToastStore.getState().show(message, 'success'),
  error: (message: string) => useToastStore.getState().show(message, 'error'),
  info: (message: string) => useToastStore.getState().show(message, 'info'),
};
