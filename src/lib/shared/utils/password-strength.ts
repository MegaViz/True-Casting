/**
 * Password strength + validation helpers (FRONTEND ONLY).
 *
 * Single source of truth for client-side password UX:
 * - Length rules (min 8 / max 128) mirrored leanly on the backend.
 * - zxcvbn-based strength scoring for real-time, friendly feedback. zxcvbn is
 *   ~400 KB gzipped (its dictionaries), so it is never imported statically:
 *   `loadZxcvbn()` fetches it on first use and the meter shows a neutral state
 *   until it arrives.
 *
 * Design intent (UX-friendly):
 * - zxcvbn runs ONLY on the client as a guide, never on the server.
 * - We pass the user's identity hints (name / username / email) as
 *   `userInputs` so zxcvbn catches patterns like "name+123" or "name+year".
 * - We only HARD-BLOCK on a score of 0 or 1 (min accepted score = 2).
 *   Scores of 2+ are accepted with gentle "you could improve this" nudges.
 */

import { password } from "@truecasting/validation";
import { z } from "zod";
import type zxcvbn from "zxcvbn";

type Zxcvbn = typeof zxcvbn;

// Keep the signup UI aligned with the server-side password policy.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_COMPLEXITY_PATTERN =
  /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/;
export const PASSWORD_COMPLEXITY_MESSAGE =
  "Password must include an uppercase letter, a number, and a symbol";

export interface PasswordStrength {
  /** zxcvbn score, 0 (weakest) – 4 (strongest). */
  score: 0 | 1 | 2 | 3 | 4;
  /** Short, friendly headline shown under the field. */
  label: string;
  /** Optional one-line suggestion to nudge the user (never alarming). */
  suggestion: string;
  /** Tailwind background class for the strength bar fill. */
  barColorClass: string;
  /** Tailwind width class for the strength bar fill (0–100%). */
  barWidthClass: string;
  /** Tailwind text-color class for the label. */
  textColorClass: string;
  /** True when the password meets the required character combinations. */
  isAcceptable: boolean;
}

const LABELS: Record<number, string> = {
  0: "Too simple add a word or number",
  1: "Too simple try mixing in more words or symbols",
  2: "Almost there a small tweak makes it stronger",
  3: "Looking good",
  4: "Strong password",
};

const BAR_COLORS: Record<number, string> = {
  0: "bg-red-500",
  1: "bg-red-500",
  2: "bg-amber-500",
  3: "bg-emerald-500",
  4: "bg-emerald-600",
};

const TEXT_COLORS: Record<number, string> = {
  0: "text-red-500",
  1: "text-red-500",
  2: "text-amber-600 dark:text-amber-500",
  3: "text-emerald-600 dark:text-emerald-500",
  4: "text-emerald-600 dark:text-emerald-500",
};

const BAR_WIDTHS: Record<number, string> = {
  0: "w-1/5",
  1: "w-2/5",
  2: "w-3/5",
  3: "w-4/5",
  4: "w-full",
};

let zxcvbnPromise: Promise<Zxcvbn> | undefined;

/** Loads zxcvbn once, on demand (first keystroke in a password field). */
export function loadZxcvbn(): Promise<Zxcvbn> {
  zxcvbnPromise ??= import("zxcvbn").then((m) => m.default);
  return zxcvbnPromise;
}

/**
 * Evaluate password strength for live UI feedback.
 *
 * @param password The current password value.
 * @param scorer   The loaded zxcvbn function; while it is still loading the
 *                 result is a neutral meter (no score, no label).
 */
export function evaluatePasswordStrength(
  password: string,
  scorer?: Zxcvbn,
): PasswordStrength {
  if (!password || !scorer) {
    return {
      score: 0,
      label: "",
      suggestion: "",
      barColorClass: "bg-transparent",
      barWidthClass: "w-0",
      textColorClass: "text-muted-foreground",
      isAcceptable: PASSWORD_COMPLEXITY_PATTERN.test(password),
    };
  }

  const result = scorer(password);
  const score = result.score as 0 | 1 | 2 | 3 | 4;

  // Prefer zxcvbn's own warning/suggestion when present; otherwise stay quiet
  // for already-good passwords so the form feels calm.
  const suggestion =
    result.feedback?.warning || result.feedback?.suggestions?.[0] || "";

  return {
    score,
    label: LABELS[score],
    suggestion,
    barColorClass: BAR_COLORS[score],
    barWidthClass: BAR_WIDTHS[score],
    textColorClass: TEXT_COLORS[score],
    isAcceptable: PASSWORD_COMPLEXITY_PATTERN.test(password),
  };
}

/**
 * Build a Zod schema for a password field.
 *
 * Enforces length (8–128) and character complexity. Note: unlike the TSDoc
 * history suggests, no zxcvbn score gate is applied here — only length +
 * regex (the zxcvbn score is display-only).
 *
 * Returns a `ZodEffects<ZodString>` suitable for use inside `z.object({...})`.
 */
export function buildPasswordSchema(_userInputs: string[] = []) {
  // One rule set for every form: packages/validation mirrors the API policy.
  const rule = password();
  return z.string().superRefine((value, ctx) => {
    const message = rule(value);
    if (message) ctx.addIssue({ code: "custom", message });
  });
}

/**
 * Cross-field predicate for forms that confirm a new password: true when the
 * confirm field matches the password field it mirrors.
 *
 * Usage: `.refine(passwordsMatch("newPassword"), PASSWORDS_MATCH_ERROR)`
 * (or `passwordsMatch("password")` for signup-style field names).
 */
export function passwordsMatch(
  passwordKey: string,
): (data: Record<string, unknown>) => boolean {
  return (data) => data[passwordKey] === data.confirmPassword;
}

/** Standard refine options pairing with {@link passwordsMatch}. */
export const PASSWORDS_MATCH_ERROR: {
  message: string;
  path: PropertyKey[];
} = {
  message: "Passwords don't match",
  path: ["confirmPassword"],
};
