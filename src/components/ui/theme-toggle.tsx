/**
 * @fileoverview Theme switcher dropdown toggling Light, Dark, and System modes with View Transitions API integration.
 */

"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, Monitor, Moon, Sun } from "@/components/ui/icons";
import { useThemeTransition } from "@/lib/shared/hooks/use-theme-transition";
import { cn } from "@/lib/utils";

/**
 * Full theme switcher dropdown offering Light, Dark, and System options with checkmarks.
 * Prevents hydration mismatches by deferring system-mode resolution until mounted.
 */
export interface ModeToggleProps {
  className?: string;
  variant?: "ghost" | "outline" | "default" | "secondary";
}

export function ModeToggle({
  className,
  variant = "ghost",
}: ModeToggleProps = {}) {
  const { theme, setTheme } = useThemeTransition();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const renderThemeIcon = () => {
    // Avoid hydration mismatch: theme is undefined on the server; client may resolve to "system" immediately.
    if (!mounted) {
      return (
        <>
          <Sun className="h-[1.1rem] w-[1.1rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-[1.1rem] w-[1.1rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
        </>
      );
    }
    if (theme === "system") {
      return <Monitor className="h-[1.1rem] w-[1.1rem]" />;
    }
    return (
      <>
        <Sun className="h-[1.1rem] w-[1.1rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
        <Moon className="absolute h-[1.1rem] w-[1.1rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
      </>
    );
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          size="icon"
          className={cn("h-10 w-10", className)}
        >
          {renderThemeIcon()}
          <span className="sr-only">Toggle theme</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="z-[100]">
        <DropdownMenuItem
          onClick={(e) => setTheme("light", e)}
          className="flex items-center gap-2"
        >
          <Sun className="h-4 w-4" />
          Light
          {theme === "light" && <Check className="h-4 w-4 ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => setTheme("dark", e)}
          className="flex items-center gap-2"
        >
          <Moon className="h-4 w-4" />
          Dark
          {theme === "dark" && <Check className="h-4 w-4 ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => setTheme("system", e)}
          className="flex items-center gap-2"
        >
          <Monitor className="h-4 w-4" />
          System
          {theme === "system" && <Check className="h-4 w-4 ml-auto" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Lives in its own module so public pages can render it without the dropdown
// and Button (and their Radix dependencies) in first-load JavaScript.
export { ThemeSegmentedControl } from "@/components/ui/theme-segmented-control";
