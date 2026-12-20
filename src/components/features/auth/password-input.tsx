"use client";

import type React from "react";
import { forwardRef, useId, useState } from "react";
import { PasswordStrengthMeter } from "@/components/features/auth/password-strength-meter";
import { Eye, EyeOff } from "@/components/ui/icons";
import { RequiredMark } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** ──────────────────────────────────────────────
 *  Main PasswordInput props
 * ────────────────────────────────────────────── */
export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  /** Show the zxcvbn-powered strength meter below the input. */
  showStrength?: boolean;
  /** Extra class applied to the outer wrapper div */
  wrapperClassName?: string;
  /** Error message below the input (from react-hook-form) */
  error?: string;
  /** Label text shown above the input */
  label?: string;
  /** Whether field is required (shows asterisk) */
  required?: boolean;
  /** Optional extra element to display to the left of the show/hide eye toggle */
  rightElement?: React.ReactNode;
}

/**
 * PasswordInput a password <input> with optional strength meter.
 *
 * Features:
 * - Show/hide password toggle
 * - Optional, calm zxcvbn strength meter (`showStrength`) color appears only
 *   on the meter bar, never on the input border, to keep the form feeling calm.
 * - react-hook-form compatible (forwardRef). Tracks the typed value internally
 *   so the meter works with uncontrolled `register(...)` usage.
 */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  (
    {
      wrapperClassName,
      error,
      label,
      required,
      className,
      onChange,
      value,
      defaultValue,
      id: propId,
      showStrength,
      rightElement,
      ...rest
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = propId || generatedId;

    const [showPassword, setShowPassword] = useState(false);
    // Track the current value for the strength meter when used uncontrolled
    // via react-hook-form's register().
    const [innerValue, setInnerValue] = useState<string>(
      typeof defaultValue === "string" ? defaultValue : "",
    );

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setInnerValue(e.target.value);
      onChange?.(e);
    };

    const currentValue = typeof value === "string" ? value : innerValue;

    return (
      <div className={cn("space-y-[var(--space-label)]", wrapperClassName)}>
        {label && (
          <label
            htmlFor={inputId}
            className="text-[length:var(--font-size-label)] font-medium text-foreground dark:text-muted-foreground"
          >
            {label}
            {required && <RequiredMark />}
          </label>
        )}

        <div className="relative">
          <input
            {...rest}
            id={inputId}
            ref={ref}
            type={showPassword ? "text" : "password"}
            value={value}
            defaultValue={defaultValue}
            onChange={handleChange}
            className={cn(
              "flex h-control-lg w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground",
              "placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring",
              "hover:border-foreground/30 dark:hover:border-white/20 transition-all duration-200",
              "disabled:cursor-not-allowed disabled:opacity-50",
              rightElement ? "pr-20" : "pr-10", // room for eye icon + action button
              error && "border-destructive focus-visible:border-destructive",
              className,
            )}
            aria-invalid={!!error}
            aria-describedby={error ? `${inputId}-error` : undefined}
          />

          {/* Optional right element (e.g. Copy button), centered next to eye toggle */}
          {rightElement && (
            <div className="absolute right-10 top-1/2 -translate-y-1/2 flex items-center z-10">
              {rightElement}
            </div>
          )}

          {/* Show / hide toggle; tabIndex={-1} keeps Tab flow on the input itself, not the toggle. */}
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 z-10 -translate-y-1/2 cursor-pointer text-muted-foreground transition-colors hover:text-foreground focus:outline-none"
            tabIndex={-1}
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Strength meter (optional) */}
        {showStrength && <PasswordStrengthMeter password={currentValue} />}

        {/* Error message */}
        {error && (
          <p
            id={`${inputId}-error`}
            className="text-xs text-red-500"
            role="alert"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);

PasswordInput.displayName = "PasswordInput";
