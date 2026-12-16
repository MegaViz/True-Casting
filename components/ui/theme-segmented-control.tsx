"use client";

import { Monitor, Moon, Sun } from "@/components/ui/icons";
import * as React from "react";
import { useThemeTransition } from "@/lib/shared/hooks/use-theme-transition";
import { cn } from "@/lib/utils";

/**
 * Linear-style tactile segmented theme switcher (Light, Dark, System) for embedding
 * directly inside dropdown menus and mobile navigation without extra header triggers.
 */
export function ThemeSegmentedControl({
  className,
  compact = false,
  onItemClick,
}: {
  className?: string;
  compact?: boolean;
  onItemClick?: () => void;
}) {
  const { theme, setTheme } = useThemeTransition();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <div
        className={cn(
          "h-7 rounded-full bg-muted/40 animate-pulse",
          compact ? "w-20" : "w-36",
          className,
        )}
      />
    );
  }

  const options = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ] as const;

  return (
    <div
      role="radiogroup"
      aria-label="Theme mode"
      className={cn(
        "inline-flex items-center rounded-full border border-border/70 bg-muted/40 p-0.5 dark:border-white/10 dark:bg-white/[0.06] shadow-xs",
        className,
      )}
    >
      {options.map(({ value, label, icon: Icon }) => {
        const isActive = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={(e) => {
              setTheme(value, e);
              onItemClick?.();
            }}
            className={cn(
              "flex items-center gap-1.5 rounded-full transition-all duration-200 text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring",
              compact ? "size-6 justify-center p-0" : "px-2.5 py-1",
              isActive
                ? "bg-foreground text-background dark:bg-white dark:text-black shadow-xs font-semibold scale-[1.02]"
                : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.04] dark:hover:bg-white/[0.06]",
            )}
            title={`${label} theme`}
            aria-label={`${label} theme`}
          >
            <Icon className={cn("shrink-0", compact ? "size-3" : "size-3.5")} />
            {!compact && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
