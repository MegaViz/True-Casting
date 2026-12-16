"use client";

/**
 * Custom styled DatePicker and DateRangePicker replacing the native
 * browser `<input type="date">` control.
 */
import { format } from "date-fns";
import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  type DateRangeValue,
  formatIsoDate,
  parseIsoDate,
} from "@/components/ui/calendar";
import { CalendarIcon, X } from "@/components/ui/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  fromYear,
  toYear,
  placeholder = "Select date",
  disabled,
  invalid,
  clearable = true,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value?: string | null;
  onChange: (isoDate: string) => void;
  min?: string;
  max?: string;
  fromYear?: number;
  toYear?: number;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  clearable?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const selected = parseIsoDate(value);
  const minDate = parseIsoDate(min);
  const maxDate = parseIsoDate(max);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-label={ariaLabel ?? placeholder}
          aria-invalid={invalid || undefined}
          className={cn(
            "flex h-control-md max-sm:min-h-12 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm text-foreground transition-colors hover:border-border-strong focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            invalid && "border-destructive focus-visible:border-destructive",
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <CalendarIcon
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <span
              className={cn(
                "truncate tabular-nums",
                !selected && "text-muted-foreground",
              )}
            >
              {selected ? format(selected, "dd MMM yyyy") : placeholder}
            </span>
          </span>
          {clearable && selected && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear date"
              onClick={(event) => {
                event.stopPropagation();
                onChange("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.stopPropagation();
                  onChange("");
                }
              }}
              className="inline-flex shrink-0 items-center justify-center max-sm:-mr-3 max-sm:size-12 rounded p-0.5 text-muted-foreground hover:bg-hover hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-3">
        <Calendar
          mode="single"
          selected={selected}
          minDate={minDate}
          maxDate={maxDate}
          fromYear={fromYear}
          toYear={toYear}
          onSelect={(date) => {
            onChange(formatIsoDate(date));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function DateRangePicker({
  id,
  from,
  to,
  onChange,
  min,
  max,
  placeholder = "Select date range",
  disabled,
  invalid,
  presets,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string;
  from?: string;
  to?: string;
  onChange: (next: { from: string; to: string }) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  presets?: readonly { label: string; from: string; to: string }[];
  className?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const fromDate = parseIsoDate(from);
  const toDate = parseIsoDate(to);
  const minDate = parseIsoDate(min);
  const maxDate = parseIsoDate(max);

  const label =
    fromDate && toDate
      ? `${format(fromDate, "dd MMM yyyy")} – ${format(toDate, "dd MMM yyyy")}`
      : fromDate
        ? `${format(fromDate, "dd MMM yyyy")} – …`
        : placeholder;

  const handleRangeSelect = (next: DateRangeValue) => {
    const nextFrom = next.from ? formatIsoDate(next.from) : "";
    const nextTo = next.to ? formatIsoDate(next.to) : "";
    onChange({ from: nextFrom, to: nextTo });
    if (next.from && next.to) {
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-label={ariaLabel ?? placeholder}
          aria-invalid={invalid || undefined}
          className={cn(
            "flex h-control-md max-sm:min-h-12 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm text-foreground transition-colors hover:border-border-strong focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            invalid && "border-destructive focus-visible:border-destructive",
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <CalendarIcon
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <span
              className={cn(
                "truncate tabular-nums",
                !fromDate && "text-muted-foreground",
              )}
            >
              {label}
            </span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-3">
        <div className="space-y-3">
          {presets && presets.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-b border-border pb-2.5">
              {presets.map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  size="sm"
                  variant={
                    from === preset.from && to === preset.to
                      ? "default"
                      : "outline"
                  }
                  onClick={() => {
                    onChange({ from: preset.from, to: preset.to });
                    setOpen(false);
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          )}
          <Calendar
            mode="range"
            range={{ from: fromDate, to: toDate }}
            minDate={minDate}
            maxDate={maxDate}
            onSelectRange={handleRangeSelect}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
