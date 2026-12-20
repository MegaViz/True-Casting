"use client";

import { useEffect, useRef } from "react";

export type RegisterDraftSave = (fn: (() => Promise<void>) | null) => void;

/** Keeps the latest async draft-save callback registered with a wizard step without re-registering on every keystroke. */
export function useDraftSave(
  register: RegisterDraftSave | undefined,
  fn: () => Promise<void>,
) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!register) return;
    register(() => ref.current());
    return () => register(null);
  }, [register]);
}
