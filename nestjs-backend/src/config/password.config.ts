/**
 * Centralized Password Configuration
 * Single source of truth for password validation rules across the backend.
 *
 * Backend validation enforces presence, length (8-128), and an
 * uppercase/digit/symbol pattern. The zxcvbn strength meter lives on the
 * frontend as a UX guide and is intentionally not run server-side.
 */

export const PASSWORD_CONFIG = {
  minLength: 8,
  maxLength: 128,
  complexityPattern: /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
  complexity:
    "Password must include an uppercase letter, a number, and a symbol",
} as const;
