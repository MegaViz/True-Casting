"use client";

/**
 * Multi-value picker. Short option lists render as toggle chips; long ones
 * (cities, languages) get a search box over a scrollable checkbox list.
 */
import { useId, useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Check, Search, X } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface MultiOption<V extends string | number> {
  value: V;
  label: string;
}

export function MultiSelect<V extends string | number>({
  id,
  options,
  value,
  onChange,
  max,
  searchThreshold = 12,
  invalid,
  "aria-label": ariaLabel,
}: {
  id?: string;
  options: readonly MultiOption<V>[];
  value: readonly V[];
  onChange: (value: V[]) => void;
  max?: number;
  searchThreshold?: number;
  invalid?: boolean;
  "aria-label"?: string;
}) {
  const fallbackId = useId();
  const baseId = id ?? fallbackId;
  const [query, setQuery] = useState("");
  const selected = new Set(value);
  const atMax = max !== undefined && value.length >= max;

  const toggle = (option: V) => {
    if (selected.has(option)) onChange(value.filter((v) => v !== option));
    else if (!atMax) onChange([...value, option]);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? options.filter((o) => o.label.toLowerCase().includes(q))
      : options;
  }, [options, query]);

  if (options.length <= searchThreshold) {
    return (
      <fieldset
        id={baseId}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        className="flex flex-wrap gap-1.5"
      >
        {options.map((option) => {
          const on = selected.has(option.value);
          return (
            <button
              key={String(option.value)}
              type="button"
              aria-pressed={on}
              disabled={!on && atMax}
              onClick={() => toggle(option.value)}
              className={cn(
                "inline-flex min-h-12 min-w-12 items-center justify-center gap-1 rounded-full sm:min-h-0 sm:min-w-0 border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                on
                  ? "border-brand bg-brand/10 text-brand"
                  : "border-border text-muted-foreground hover:bg-hover hover:text-foreground",
                invalid && !on && "border-destructive/50",
              )}
            >
              {on && <Check className="h-3 w-3" aria-hidden />}
              {option.label}
            </button>
          );
        })}
      </fieldset>
    );
  }

  const labelOf = new Map(options.map((o) => [o.value, o.label]));
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Selected">
          {value.map((v) => (
            <li key={String(v)}>
              <button
                type="button"
                onClick={() => toggle(v)}
                className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1 rounded-full sm:min-h-0 sm:min-w-0 border border-brand bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand"
                aria-label={`Remove ${labelOf.get(v) ?? v}`}
              >
                {labelOf.get(v) ?? String(v)}
                <X className="h-3 w-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        id={baseId}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search…"
        aria-label={ariaLabel ? `Search ${ariaLabel}` : "Search options"}
        aria-invalid={invalid || undefined}
        icon={<Search className="h-3.5 w-3.5" aria-hidden />}
      />
      <ul className="max-h-44 overflow-y-auto rounded-md border border-border">
        {filtered.slice(0, 200).map((option) => {
          const on = selected.has(option.value);
          return (
            <li key={String(option.value)}>
              <label className="flex min-h-12 cursor-pointer items-center sm:min-h-0 gap-2.5 px-3 py-1.5 text-sm hover:bg-hover">
                <Checkbox
                  checked={on}
                  disabled={!on && atMax}
                  onCheckedChange={() => toggle(option.value)}
                />
                {option.label}
              </label>
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="px-3 py-2 text-sm text-muted-foreground">
            No matches
          </li>
        )}
      </ul>
      {max !== undefined && (
        <p className="text-xs text-muted-foreground">
          {value.length}/{max} selected
        </p>
      )}
    </div>
  );
}
