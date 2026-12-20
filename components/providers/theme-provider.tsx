"use client";

import type { ThemeProviderProps } from "next-themes";
/**
 * Thin wrapper around next-themes; all theme config (attribute, defaultTheme)
 * is passed via props from the root layout.
 */
import { ThemeProvider as NextThemesProvider } from "next-themes";

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>;
}
