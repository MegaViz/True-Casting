"use client";

import { useEffect, useState } from "react";
import {
  evaluatePasswordStrength,
  loadZxcvbn,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/lib/shared/utils/password-strength";
import { cn } from "@/lib/utils";

interface PasswordStrengthMeterProps {
  password?: string;
  className?: string;
}

/**
 * PasswordStrengthMeter a subtle, calm strength indicator.
 *
 * - Color (red/amber/green) appears ONLY on the bar, never on the input border.
 * - Friendly, non-alarming copy ("Looking good", "Almost there…").
 * - Gentle character-count guidance as the user types.
 */
export function PasswordStrengthMeter({
  password = "",
  className,
}: PasswordStrengthMeterProps) {
  const [scorer, setScorer] =
    useState<Awaited<ReturnType<typeof loadZxcvbn>>>();
  const hasPassword = password.length > 0;

  // The dictionaries download on the first keystroke, not with the page.
  useEffect(() => {
    if (!hasPassword || scorer) return;
    let cancelled = false;
    loadZxcvbn().then((fn) => {
      // setState with a function value must be wrapped, or React would call it.
      if (!cancelled) setScorer(() => fn);
    });
    return () => {
      cancelled = true;
    };
  }, [hasPassword, scorer]);

  if (!hasPassword) return null;

  const { label, suggestion, barColorClass, barWidthClass, textColorClass } =
    evaluatePasswordStrength(password, scorer);

  const length = password.length;
  const tooShort = length < PASSWORD_MIN_LENGTH;
  const tooLong = length > PASSWORD_MAX_LENGTH;

  // Soft, non-aggressive length guidance shown to the right of the label.
  const countHint = tooShort
    ? `${length}/${PASSWORD_MIN_LENGTH} min`
    : tooLong
      ? `${length}/${PASSWORD_MAX_LENGTH} max`
      : `${length} characters`;

  return (
    <div className={cn("mt-2 space-y-1.5", className)} aria-live="polite">
      {/* Strength bar color lives here only */}
      {/* Below PASSWORD_MIN_LENGTH the band is forced to the red stub so the score is never overstated. */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300 ease-out",
            tooShort ? "bg-red-500 w-1/5" : cn(barColorClass, barWidthClass),
          )}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <p
          className={cn(
            "text-xs font-medium",
            tooShort ? "text-red-500" : textColorClass,
          )}
        >
          {tooShort ? "Keep going a bit longer" : label}
        </p>
        <span className="text-[11px] text-muted-foreground">{countHint}</span>
      </div>

      {/* Optional gentle suggestion only when there's something helpful to say */}
      {!tooShort && suggestion && (
        <p className="text-[11px] text-muted-foreground">{suggestion}</p>
      )}
    </div>
  );
}
