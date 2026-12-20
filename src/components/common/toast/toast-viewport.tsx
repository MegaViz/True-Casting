"use client";

import * as ToastPrimitives from "@radix-ui/react-toast";

export function ToastViewport() {
  return (
    <ToastPrimitives.Viewport className="pointer-events-none fixed bottom-0 right-0 z-[100] flex max-h-screen w-full flex-col-reverse items-end gap-2.5 p-4 sm:max-w-[420px] sm:p-5" />
  );
}
