"use client";

/**
 * Phone number input with searchable country-code selector (India +91 default),
 * 5+5 Indian mobile grouping, paste sanitization, libphonenumber-js validation
 * for international numbers, and inline errors.
 */
import type { CountryCode } from "libphonenumber-js";
import * as React from "react";
import {
  formatNationalPhone,
  getCountryOption,
  getCountryOptions,
  sanitizeNationalDigits,
  toE164Phone,
  validatePhone,
} from "@/app/(app)/auth/utils/phone";
import { AlertCircle, Check, ChevronDown, Search } from "@/components/ui/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface PhoneInputProps {
  id?: string;
  country: CountryCode;
  onCountryChange: (country: CountryCode) => void;
  /** National digits (no country dial prefix, no spaces). */
  value: string;
  onChange: (digits: string) => void;
  disabled?: boolean;
  error?: string | null;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  "aria-describedby"?: string;
  onBlur?: () => void;
}

export function PhoneInput({
  id,
  country,
  onCountryChange,
  value,
  onChange,
  disabled,
  error,
  placeholder,
  autoFocus,
  className,
  "aria-describedby": ariaDescribedBy,
  onBlur,
}: PhoneInputProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const countries = React.useMemo(() => getCountryOptions(), []);
  const current = React.useMemo(() => getCountryOption(country), [country]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        c.dialCode.replace("+", "").includes(q) ||
        c.code.toLowerCase().includes(q),
    );
  }, [countries, query]);

  const display = formatNationalPhone(value, country);
  const computedPlaceholder =
    placeholder ?? (country === "IN" ? "98765 43210" : "Phone number");
  const isInvalid = Boolean(error);

  const handleTextChange = (raw: string) => {
    const { digits, detectedCountry } = sanitizeNationalDigits(raw, country);
    if (detectedCountry && detectedCountry !== country) {
      onCountryChange(detectedCountry);
    }
    onChange(digits);
  };

  return (
    <div className={cn("w-full space-y-1.5", className)}>
      <div
        className={cn(
          "flex h-control-md w-full items-center rounded-md border bg-background transition-colors duration-150",
          isInvalid
            ? "border-destructive focus-within:border-destructive focus-within:ring-2 focus-within:ring-destructive/20"
            : "border-input hover:border-border-strong focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setQuery("");
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label={`Country code ${current.name} ${current.dialCode}`}
              className="flex h-full shrink-0 items-center gap-1.5 rounded-l-md border-r border-border px-3 text-sm font-medium text-foreground transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span aria-hidden className="text-base leading-none">
                {current.flag}
              </span>
              <span className="tabular-nums">{current.dialCode}</span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 text-muted-foreground transition-transform duration-150",
                  open && "rotate-180",
                )}
                aria-hidden
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-72 p-0"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              inputRef.current?.focus();
            }}
          >
            <div className="flex items-center gap-2 border-b border-border px-3 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search country or code…"
                aria-label="Search country or dial code"
                autoFocus
                className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
            </div>
            <ul
              role="listbox"
              aria-label="Country codes"
              className="max-h-60 overflow-y-auto p-1"
            >
              {filtered.length === 0 ? (
                <li className="px-3 py-4 text-center text-xs text-muted-foreground">
                  No matching countries
                </li>
              ) : (
                filtered.map((item) => {
                  const selected = item.code === country;
                  return (
                    <li key={item.code}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onCountryChange(item.code);
                          onChange(
                            sanitizeNationalDigits(value, item.code).digits,
                          );
                          setOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-sm transition-colors",
                          selected
                            ? "bg-selection font-medium text-foreground"
                            : "text-foreground hover:bg-hover",
                        )}
                      >
                        <span aria-hidden className="text-base leading-none">
                          {item.flag}
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          {item.name}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {item.dialCode}
                        </span>
                        {selected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-brand" />
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </PopoverContent>
        </Popover>

        <input
          ref={inputRef}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          autoFocus={autoFocus}
          disabled={disabled}
          value={display}
          placeholder={computedPlaceholder}
          maxLength={country === "IN" ? 11 : 22}
          aria-invalid={isInvalid || undefined}
          aria-describedby={isInvalid && id ? `${id}-error` : ariaDescribedBy}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={onBlur}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm tabular-nums text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
      </div>

      {error && (
        <p
          id={id ? `${id}-error` : undefined}
          role="alert"
          className="flex items-center gap-1.5 text-xs font-medium text-destructive"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export { toE164Phone, validatePhone };
