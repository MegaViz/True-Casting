"use client";

/**
 * Filter state kept in the URL search params, so filtered views are
 * shareable and survive back/forward navigation.
 */
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

export function useUrlState<K extends string>(names: readonly K[]) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const values = useMemo(() => {
    const out = {} as Record<K, string>;
    for (const name of names) out[name] = params.get(name) ?? "";
    return out;
  }, [params, names]);

  const set = useCallback(
    (patch: Partial<Record<K, string | number | null | undefined>>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === null || value === "")
          next.delete(key);
        else next.set(key, String(value));
      }
      const query = next.toString();
      router.replace(`${pathname}${query ? `?${query}` : ""}` as Route, {
        scroll: false,
      });
    },
    [params, pathname, router],
  );

  return [values, set] as const;
}
