"use client";

/**
 * Shared accessible tab bar (`pill` and `underline` variants) plus link-based
 * `TabLinkBar` for route-driven sub-navigation. Supports arrow/Home/End
 * keyboard navigation, ARIA roles, count badges, icons, and horizontal scroll.
 */
import "./tabs.css";
import { m, useReducedMotion } from "framer-motion";
import type { Route } from "next";
import Link from "next/link";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export interface TabItem<V extends string> {
  value: V;
  label: string;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface TabLinkItem {
  href: string;
  label: string;
  count?: number;
  icon?: ReactNode;
}

type TabVariant = "pill" | "underline";
type TabSize = "sm" | "md" | "lg";

const SIZE_CLASSES: Record<TabSize, string> = {
  sm: "min-h-11 px-2.5 text-xs sm:min-h-0 sm:h-7",
  md: "min-h-11 px-3 text-[13px] sm:min-h-0 sm:h-8",
  lg: "min-h-11 px-3.5 text-sm sm:min-h-0 sm:h-9",
};

function ScrollableTabsFrame({
  scrollRef,
  disabled,
  children,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [edges, setEdges] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const el = scrollRef.current;
    if (!el || disabled) {
      setEdges({ left: false, right: false });
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setEdges({ left: false, right: false });
      return;
    }
    setEdges({
      left: el.scrollLeft > 4,
      right: el.scrollLeft < maxScroll - 4,
    });
  }, [disabled, scrollRef]);

  useEffect(() => {
    update();
    const el = scrollRef.current;
    if (!el || disabled) return;
    el.addEventListener("scroll", update, { passive: true });
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [disabled, scrollRef, update]);

  const scrollBy = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(160, Math.round(el.clientWidth * 0.65)),
      behavior: "smooth",
    });
  };

  return (
    <div className="relative min-w-0 max-w-full">
      {children}
      {edges.left && (
        <button
          type="button"
          aria-label="Scroll tabs left"
          onClick={() => scrollBy(-1)}
          className="absolute inset-y-0 left-0 z-20 inline-flex min-h-11 w-9 items-center justify-start bg-gradient-to-r from-background via-background/95 to-transparent pl-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0 sm:w-7"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
      )}
      {edges.right && (
        <button
          type="button"
          aria-label="Scroll tabs right"
          onClick={() => scrollBy(1)}
          className="absolute inset-y-0 right-0 z-20 inline-flex min-h-11 w-9 items-center justify-end bg-gradient-to-l from-background via-background/95 to-transparent pr-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0 sm:w-7"
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

function moveFocus(
  refs: React.MutableRefObject<(HTMLElement | null)[]>,
  event: KeyboardEvent<HTMLElement>,
  index: number,
  length: number,
  onSelect?: (nextIndex: number) => void,
) {
  let next = -1;
  if (event.key === "ArrowRight") next = (index + 1) % length;
  else if (event.key === "ArrowLeft") next = (index - 1 + length) % length;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = length - 1;
  if (next < 0) return;
  event.preventDefault();
  refs.current[next]?.focus();
  onSelect?.(next);
}

export function TabBar<V extends string>({
  items,
  value,
  onChange,
  label,
  variant = "pill",
  size = "md",
  fullWidth = false,
  className,
}: {
  items: readonly TabItem<V>[];
  value: V;
  onChange: (value: V) => void;
  label: string;
  variant?: TabVariant;
  size?: TabSize;
  fullWidth?: boolean;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const layoutGroupId = useId();
  const reduceMotion = useReducedMotion() ?? false;
  const isUnderline = variant === "underline";
  const wrapped = className?.includes("flex-wrap") ?? false;

  return (
    <ScrollableTabsFrame scrollRef={scrollRef} disabled={wrapped}>
      <div
        ref={scrollRef}
        role="tablist"
        aria-label={label}
        data-tabs-variant={variant}
        data-tabs-size={size}
        className={cn(
          "flotick-tabs-list max-w-full min-w-0 overflow-x-auto",
          isUnderline
            ? "flex items-center gap-1 border-b border-border bg-transparent p-0"
            : cn(
                "inline-flex items-center gap-1 rounded-lg border border-border bg-surface-2/85 p-1",
                fullWidth && "flex w-full",
              ),
          className,
        )}
      >
        {items.map((item, index) => {
          const active = item.value === value;
          return (
            <button
              key={item.value}
              ref={(element) => {
                refs.current[index] = element;
              }}
              type="button"
              role="tab"
              disabled={item.disabled}
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              data-state={active ? "active" : "inactive"}
              onClick={() => !item.disabled && onChange(item.value)}
              onKeyDown={(event) => {
                moveFocus(refs, event, index, items.length, (nextIndex) => {
                  const target = items[nextIndex];
                  if (target && !target.disabled) onChange(target.value);
                });
              }}
              className={cn(
                "flotick-tab relative inline-flex shrink-0 items-center justify-center gap-1.5 font-medium whitespace-nowrap select-none disabled:pointer-events-none disabled:opacity-45",
                SIZE_CLASSES[size],
                fullWidth && !isUnderline && "flex-1",
                isUnderline
                  ? cn(
                      "-mb-px rounded-t-md px-3.5 py-2 transition-colors",
                      active
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )
                  : cn(
                      "rounded-md transition-colors",
                      active
                        ? "font-semibold text-background"
                        : "text-muted-foreground hover:bg-hover hover:text-foreground",
                    ),
              )}
            >
              {active && (
                <m.span
                  layoutId={`${layoutGroupId}-indicator`}
                  aria-hidden="true"
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 460, damping: 36 }
                  }
                  className={cn(
                    isUnderline
                      ? "absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-brand"
                      : "flotick-tab-indicator absolute inset-0 rounded-md bg-foreground shadow-xs",
                  )}
                />
              )}
              <span className="flotick-tab-label relative z-10 inline-flex items-center gap-1.5">
                {item.icon}
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span
                    className={cn(
                      "flotick-tab-count rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums",
                      active && !isUnderline
                        ? "bg-background/20 text-background"
                        : "bg-muted text-muted-foreground",
                    )}
                    data-zero={item.count === 0}
                  >
                    {item.count}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </ScrollableTabsFrame>
  );
}

/** Route-based tabs sharing the same keyboard navigation and visual indicator. */
export function TabLinkBar({
  items,
  activeHref,
  label,
  variant = "underline",
  size = "md",
  className,
}: {
  items: readonly TabLinkItem[];
  activeHref: string;
  label: string;
  variant?: TabVariant;
  size?: TabSize;
  className?: string;
}) {
  const refs = useRef<(HTMLAnchorElement | null)[]>([]);
  const scrollRef = useRef<HTMLElement>(null);
  const layoutGroupId = useId();
  const reduceMotion = useReducedMotion() ?? false;
  const isUnderline = variant === "underline";
  const wrapped = className?.includes("flex-wrap") ?? false;

  return (
    <ScrollableTabsFrame scrollRef={scrollRef} disabled={wrapped}>
      <nav
        ref={scrollRef}
        aria-label={label}
        className={cn(
          "flotick-tabs-list max-w-full min-w-0 overflow-x-auto",
          isUnderline
            ? "flex items-center gap-1 border-b border-border bg-transparent p-0"
            : "inline-flex items-center gap-1 rounded-lg border border-border bg-surface-2/85 p-1",
          className,
        )}
      >
        {items.map((item, index) => {
          const active = item.href === activeHref;
          return (
            <Link
              key={item.href}
              ref={(element) => {
                refs.current[index] = element;
              }}
              href={item.href as Route}
              aria-current={active ? "page" : undefined}
              data-state={active ? "active" : "inactive"}
              onKeyDown={(event) => moveFocus(refs, event, index, items.length)}
              className={cn(
                "flotick-tab relative inline-flex shrink-0 items-center justify-center gap-1.5 font-medium whitespace-nowrap select-none",
                SIZE_CLASSES[size],
                isUnderline
                  ? cn(
                      "-mb-px rounded-t-md px-3.5 py-2 transition-colors",
                      active
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )
                  : cn(
                      "rounded-md transition-colors",
                      active
                        ? "font-semibold text-background"
                        : "text-muted-foreground hover:bg-hover hover:text-foreground",
                    ),
              )}
            >
              {active && (
                <m.span
                  layoutId={`${layoutGroupId}-link-indicator`}
                  aria-hidden="true"
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 460, damping: 36 }
                  }
                  className={cn(
                    isUnderline
                      ? "absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-brand"
                      : "flotick-tab-indicator absolute inset-0 rounded-md bg-foreground shadow-xs",
                  )}
                />
              )}
              <span className="flotick-tab-label relative z-10 inline-flex items-center gap-1.5">
                {item.icon}
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span
                    className={cn(
                      "flotick-tab-count rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums",
                      active && !isUnderline
                        ? "bg-background/20 text-background"
                        : "bg-muted text-muted-foreground",
                    )}
                    data-zero={item.count === 0}
                  >
                    {item.count}
                  </span>
                )}
              </span>
            </Link>
          );
        })}
      </nav>
    </ScrollableTabsFrame>
  );
}
