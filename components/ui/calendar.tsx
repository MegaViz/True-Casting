"use client";

/**
 * Custom accessible Calendar grid built with date-fns, themed with Spotlight
 * tokens. Supports single-date and date-range selection, quick month/year
 * switching (for DOB & long horizons), min/max bounds, and keyboard navigation.
 */
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  isValid,
  isWithinInterval,
  parseISO,
  setMonth,
  setYear,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import * as React from "react";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { OptionSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export interface DateRangeValue {
  from?: Date;
  to?: Date;
}

function clampMonth(month: Date, minDate?: Date, maxDate?: Date): Date {
  if (minDate && isBefore(endOfMonth(month), startOfDay(minDate))) {
    return startOfMonth(minDate);
  }
  if (maxDate && isAfter(startOfMonth(month), startOfDay(maxDate))) {
    return startOfMonth(maxDate);
  }
  return month;
}

export function Calendar({
  mode = "single",
  selected,
  range,
  onSelect,
  onSelectRange,
  minDate,
  maxDate,
  fromYear,
  toYear,
  className,
}: {
  mode?: "single" | "range";
  selected?: Date;
  range?: DateRangeValue;
  onSelect?: (date: Date) => void;
  onSelectRange?: (range: DateRangeValue) => void;
  minDate?: Date;
  maxDate?: Date;
  fromYear?: number;
  toYear?: number;
  className?: string;
}) {
  const initialFocus =
    selected ?? range?.from ?? clampMonth(new Date(), minDate, maxDate);
  const [month, setCurrentMonth] = React.useState<Date>(() =>
    startOfMonth(isValid(initialFocus) ? initialFocus : new Date()),
  );
  const [focusedDay, setFocusedDay] = React.useState<Date | null>(null);
  const dayRefs = React.useRef<Map<string, HTMLButtonElement | null>>(
    new Map(),
  );

  React.useEffect(() => {
    if (selected && isValid(selected)) {
      setCurrentMonth(startOfMonth(selected));
    }
  }, [selected]);

  const currentYear = new Date().getFullYear();
  const minYear =
    fromYear ?? (minDate ? minDate.getFullYear() : currentYear - 10);
  const maxYear = toYear ?? (maxDate ? maxDate.getFullYear() : currentYear + 5);

  const yearOptions = React.useMemo(() => {
    const start = Math.min(minYear, maxYear);
    const end = Math.max(minYear, maxYear);
    const list: { value: string; label: string }[] = [];
    for (let y = end; y >= start; y -= 1) {
      list.push({ value: String(y), label: String(y) });
    }
    return list;
  }, [minYear, maxYear]);

  const monthOptions = React.useMemo(
    () => MONTHS.map((label, i) => ({ value: String(i), label })),
    [],
  );

  const days = React.useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [month]);

  const isDisabled = (day: Date): boolean => {
    const d = startOfDay(day);
    if (minDate && isBefore(d, startOfDay(minDate))) return true;
    if (maxDate && isAfter(d, startOfDay(maxDate))) return true;
    return false;
  };

  const handleDayClick = (day: Date) => {
    if (isDisabled(day)) return;
    if (mode === "single") {
      onSelect?.(day);
      return;
    }
    const from = range?.from;
    const to = range?.to;
    if (!from || (from && to)) {
      onSelectRange?.({ from: day, to: undefined });
      return;
    }
    if (isBefore(day, from)) {
      onSelectRange?.({ from: day, to: from });
    } else {
      onSelectRange?.({ from, to: day });
    }
  };

  const moveDayFocus = (base: Date, deltaDays: number) => {
    const next = addDays(base, deltaDays);
    setFocusedDay(next);
    if (!isSameMonth(next, month)) {
      setCurrentMonth(startOfMonth(next));
    }
    requestAnimationFrame(() => {
      dayRefs.current.get(format(next, "yyyy-MM-dd"))?.focus();
    });
  };

  const today = startOfDay(new Date());

  return (
    <div className={cn("w-[280px] select-none", className)}>
      <div className="mb-3 flex items-center justify-between gap-1.5">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-1">
          <OptionSelect
            aria-label="Month"
            value={String(month.getMonth())}
            onValueChange={(val) =>
              setCurrentMonth((m) => setMonth(m, Number(val)))
            }
            options={monthOptions}
            className="h-7 flex-1 px-2 text-xs font-medium"
            contentClassName="max-h-60 min-w-[max(7.5rem,var(--radix-select-trigger-width))]"
          />
          <OptionSelect
            aria-label="Year"
            value={String(month.getFullYear())}
            onValueChange={(val) =>
              setCurrentMonth((m) => setYear(m, Number(val)))
            }
            options={yearOptions}
            className="h-7 w-[74px] px-2 text-xs font-medium"
            contentClassName="max-h-60 min-w-[max(5.5rem,var(--radix-select-trigger-width))]"
          />
        </div>

        <button
          type="button"
          aria-label="Next month"
          onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div
        role="grid"
        aria-label={format(month, "MMMM yyyy")}
        className="space-y-1"
      >
        <div role="row" className="grid grid-cols-7 gap-0.5 text-center">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              role="columnheader"
              className="py-1 text-[11px] font-medium text-muted-foreground"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5">
          {days.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const outside = !isSameMonth(day, month);
            const disabled = isDisabled(day);
            const isToday = isSameDay(day, today);
            const isSingleSelected =
              mode === "single" && selected ? isSameDay(day, selected) : false;
            const isRangeStart =
              mode === "range" && range?.from
                ? isSameDay(day, range.from)
                : false;
            const isRangeEnd =
              mode === "range" && range?.to ? isSameDay(day, range.to) : false;
            const isInRange =
              mode === "range" &&
              range?.from &&
              range?.to &&
              isWithinInterval(startOfDay(day), {
                start: startOfDay(range.from),
                end: startOfDay(range.to),
              });
            const isEndpoint = isSingleSelected || isRangeStart || isRangeEnd;
            const isTabTarget = focusedDay
              ? isSameDay(day, focusedDay)
              : isEndpoint || isToday || day.getDate() === 1;

            return (
              <button
                key={key}
                ref={(el) => {
                  dayRefs.current.set(key, el);
                }}
                type="button"
                role="gridcell"
                disabled={disabled}
                aria-selected={isEndpoint || Boolean(isInRange)}
                aria-label={format(day, "EEEE, MMMM d, yyyy")}
                tabIndex={isTabTarget ? 0 : -1}
                onClick={() => handleDayClick(day)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight") {
                    event.preventDefault();
                    moveDayFocus(day, 1);
                  } else if (event.key === "ArrowLeft") {
                    event.preventDefault();
                    moveDayFocus(day, -1);
                  } else if (event.key === "ArrowDown") {
                    event.preventDefault();
                    moveDayFocus(day, 7);
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    moveDayFocus(day, -7);
                  }
                }}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-md text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30",
                  outside && !isEndpoint && "text-muted-foreground/50",
                  !outside &&
                    !isEndpoint &&
                    !isInRange &&
                    "text-foreground hover:bg-hover",
                  isInRange && !isEndpoint && "bg-accent/15 text-foreground",
                  isEndpoint &&
                    "bg-brand font-semibold text-brand-foreground shadow-xs",
                  isToday &&
                    !isEndpoint &&
                    "border border-brand/50 font-semibold text-brand",
                )}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function parseIsoDate(raw: string | null | undefined): Date | undefined {
  if (!raw || raw.length < 10) return undefined;
  const parsed = parseISO(raw.slice(0, 10));
  return isValid(parsed) ? parsed : undefined;
}

export function formatIsoDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}
