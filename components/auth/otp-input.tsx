"use client";

/** Six single-digit boxes for the one-time code (paste fills every box). */
import { type KeyboardEvent, useRef } from "react";
import { cn } from "@/lib/utils";

const LENGTH = 6;

export function OtpInput({
  value,
  onChange,
  invalid,
  disabled,
  label = "Verification code",
}: {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (index: number) =>
    refs.current[Math.max(0, Math.min(LENGTH - 1, index))]?.focus();

  const setFrom = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    if (!digits) return;
    const next = (value.slice(0, index) + digits).slice(0, LENGTH);
    onChange(next);
    focus(next.length);
  };

  const onKey = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowLeft") return focus(index - 1);
    if (event.key === "ArrowRight") return focus(index + 1);
    if (event.key !== "Backspace") return;
    event.preventDefault();
    const at = value[index] ? index : index - 1;
    if (at < 0) return;
    onChange(value.slice(0, at));
    focus(at);
  };

  return (
    <fieldset className="grid grid-cols-6 gap-2" aria-label={label}>
      {Array.from({ length: LENGTH }, (_, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el;
          }}
          aria-label={`Digit ${index + 1}`}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={LENGTH}
          disabled={disabled}
          value={value[index] ?? ""}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setFrom(index, event.target.value)}
          onKeyDown={(event) => onKey(index, event)}
          className={cn(
            "h-12 w-full rounded-md border bg-background text-center text-lg font-semibold tabular-nums outline-none transition-colors focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
            invalid ? "border-destructive" : "border-border",
          )}
        />
      ))}
    </fieldset>
  );
}
