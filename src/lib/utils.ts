/**
 * Grab-bag of small shared helpers: Tailwind class merging, initials,
 * and client-side validation patterns.
 */
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// String utilities
export function generateInitials(name: string): string {
  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return "";
  }
  const words = name.trim().split(/\s+/);
  if (words.length === 1) {
    return words[0].substring(0, 2).toUpperCase();
  }
  return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
}

// Validation utilities
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Returns a real-time email format error message while typing (or undefined
 * once valid / empty unless `required` is true).
 */
export function emailFieldError(
  value: string,
  { required = false, label = "email address" } = {},
): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return required ? `Enter your ${label}.` : undefined;
  }
  if (!isValidEmail(trimmed)) {
    return `Enter a valid ${label} (e.g. name@example.com).`;
  }
  return undefined;
}

// Common validation patterns
// Client-side convenience only; the backend re-validates everything.
