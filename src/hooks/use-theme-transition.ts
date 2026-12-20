"use client";

import { type UseThemeProps, useTheme } from "next-themes";
import { useCallback, useRef } from "react";

type ViewTransitionApi = {
  startViewTransition: (callback: () => Promise<void> | void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

export type ThemeTransitionEvent =
  | React.MouseEvent<HTMLElement>
  | MouseEvent
  | React.SyntheticEvent<HTMLElement>
  | null
  | undefined;

export type ThemeTransitionValue = string | ((prevTheme: string) => string);

/** Dark theme ids (the app ships light, dark and system only). */
const DARK_THEME_IDS = ["dark"] as const;

/** Built-in dark themes (custom themes are resolved by the store and fall back to a plain swap). */
function isDarkMode(mode: string): boolean {
  return (DARK_THEME_IDS as readonly string[]).includes(mode);
}

/**
 * Extracts click or element center coordinates from an event or active element.
 */
function getTransitionOrigin(event?: ThemeTransitionEvent): {
  x: number;
  y: number;
} {
  if (typeof window === "undefined") {
    return { x: 0, y: 0 };
  }

  // 1. Explicit mouse event client coordinates
  if (
    event &&
    "clientX" in event &&
    typeof event.clientX === "number" &&
    event.clientX > 0
  ) {
    return { x: event.clientX, y: event.clientY };
  }

  // 2. Element bounding client rect center if currentTarget exists
  if (
    event &&
    "currentTarget" in event &&
    event.currentTarget instanceof HTMLElement
  ) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }

  // 3. Focused/active interactive element center
  if (
    typeof document !== "undefined" &&
    document.activeElement instanceof HTMLElement &&
    document.activeElement !== document.body
  ) {
    const rect = document.activeElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }

  // 4. Default fallback: Center of the viewport
  return {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  };
}

/**
 * Calculates max radius from origin to farthest viewport corner.
 */
function getRadiusToFarthestCorner(x: number, y: number): number {
  if (typeof window === "undefined") return 0;
  const maxDistance = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  return Math.ceil(maxDistance) + 4;
}

/**
 * Determines whether switching to newTheme will actually toggle the visual dark/light mode.
 */
function willThemeChangeVisually(
  newTheme: string,
  currentTheme?: string,
  resolvedTheme?: string,
): boolean {
  if (typeof window === "undefined" || !currentTheme) return false;
  if (currentTheme === newTheme) return false;

  const currentEffective =
    resolvedTheme ??
    (document.documentElement.classList.contains("dark") ? "dark" : "light");

  let nextEffective = isDarkMode(newTheme) ? "dark" : newTheme;
  if (newTheme === "system") {
    nextEffective = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  return currentEffective !== nextEffective;
}

/**
 * Updates the theme and awaits actual DOM class change on documentElement.
 */
function applyThemeChangeWithDomSync(
  newTheme: string,
  rawSetTheme: (theme: string) => void,
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") {
      rawSetTheme(newTheme);
      resolve();
      return;
    }

    const root = document.documentElement;
    const isDarkTarget =
      isDarkMode(newTheme) ||
      (newTheme === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    let finished = false;
    const complete = () => {
      if (!finished) {
        finished = true;
        observer.disconnect();
        resolve();
      }
    };

    const flushFramesAndComplete = () => {
      // Force immediate style recalibration so variables and colors commit
      void root.offsetHeight;

      // In test environments, complete immediately to avoid timer divergence
      if (typeof process !== "undefined" && process.env?.NODE_ENV === "test") {
        complete();
        return;
      }

      if (typeof requestAnimationFrame !== "undefined") {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            complete();
          });
        });
      } else {
        complete();
      }
    };

    const observer = new MutationObserver(() => {
      const isDarkNow = root.classList.contains("dark");
      if (isDarkNow === isDarkTarget) {
        flushFramesAndComplete();
      }
    });

    observer.observe(root, { attributes: true, attributeFilter: ["class"] });

    // Inform browser early to prevent default light UA borders/scrollbars
    root.style.colorScheme = isDarkTarget ? "dark" : "light";
    rawSetTheme(newTheme);

    // If target class is already present synchronously
    if (root.classList.contains("dark") === isDarkTarget) {
      flushFramesAndComplete();
    }

    setTimeout(complete, 160);
  });
}

/**
 * Runs smooth CSS fallback transition for browsers lacking View Transitions API.
 */
function applyFallbackTransition(
  newTheme: string,
  rawSetTheme: (theme: string) => void,
): void {
  if (typeof document === "undefined") {
    rawSetTheme(newTheme);
    return;
  }

  const root = document.documentElement;
  root.classList.add("theme-transitioning");
  rawSetTheme(newTheme);

  window.setTimeout(() => {
    root.classList.remove("theme-transitioning");
  }, 350);
}

/**
 * Executes modern View Transitions API with circular expansion clipPath.
 */
function executeViewTransition(
  resolvedNewTheme: string,
  rawSetTheme: (theme: string) => void,
  event?: ThemeTransitionEvent,
  onComplete?: () => void,
): void {
  const { x, y } = getTransitionOrigin(event);
  const endRadius = getRadiusToFarthestCorner(x, y);

  // Freeze element transitions before taking the initial snapshot
  if (typeof document !== "undefined") {
    document.documentElement.classList.add("theme-view-transitioning");
    document.documentElement.style.setProperty(
      "--theme-transition-x",
      `${x}px`,
    );
    document.documentElement.style.setProperty(
      "--theme-transition-y",
      `${y}px`,
    );
    document.documentElement.style.setProperty(
      "--theme-transition-r",
      `${endRadius}px`,
    );
  }

  let isCleanedUp = false;
  const cleanup = () => {
    if (isCleanedUp) return;
    isCleanedUp = true;
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("theme-view-transitioning");
      document.documentElement.style.removeProperty("--theme-transition-x");
      document.documentElement.style.removeProperty("--theme-transition-y");
      document.documentElement.style.removeProperty("--theme-transition-r");
    }
    onComplete?.();
  };

  try {
    const viewTransitionDoc = document as unknown as ViewTransitionApi;
    const transition = viewTransitionDoc.startViewTransition(async () => {
      await applyThemeChangeWithDomSync(resolvedNewTheme, rawSetTheme);
    });

    transition.ready
      .then(() => {
        const animation = document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 400,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );

        animation.onfinish = () => {
          cleanup();
        };
      })
      .catch(() => {
        cleanup();
      });

    transition.finished
      .then(
        () => cleanup(),
        () => cleanup(),
      )
      .catch(() => {
        cleanup();
      });

    // Safety fallback timeout to ensure cleanup runs even if tab is backgrounded
    setTimeout(cleanup, 800);
  } catch {
    cleanup();
    applyFallbackTransition(resolvedNewTheme, rawSetTheme);
  }
}

export interface UseThemeTransitionReturn
  extends Pick<UseThemeProps, "theme" | "resolvedTheme" | "systemTheme"> {
  setTheme: (
    newTheme: ThemeTransitionValue,
    event?: ThemeTransitionEvent,
  ) => void;
  rawSetTheme: (newTheme: string) => void;
}

/**
 * Unified hook for smooth, minimalistic theme transitions.
 * Wraps the appearance `useTheme` and automatically coordinates:
 * 1. View Transitions API circular reveal animation originating from click/button coordinates
 * 2. Scoped CSS property transition fallback for unsupported browsers
 * 3. Strict prefers-reduced-motion obedience
 */
export function useThemeTransition(): UseThemeTransitionReturn {
  const nextThemes = useTheme();
  const { theme, resolvedTheme, setTheme: rawSetTheme } = nextThemes;
  const isTransitioningRef = useRef(false);

  const setThemeWithTransition = useCallback(
    (newTheme: ThemeTransitionValue, event?: ThemeTransitionEvent) => {
      const resolvedNewTheme =
        typeof newTheme === "function" ? newTheme(theme ?? "system") : newTheme;

      // Avoid redundant transitions
      if (resolvedNewTheme === theme) return;

      if (!willThemeChangeVisually(resolvedNewTheme, theme, resolvedTheme)) {
        rawSetTheme(resolvedNewTheme);
        return;
      }

      // Check prefers-reduced-motion
      if (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        rawSetTheme(resolvedNewTheme);
        return;
      }

      // Guard against rapid duplicate clicks during transition
      if (isTransitioningRef.current) {
        rawSetTheme(resolvedNewTheme);
        return;
      }

      if (
        typeof document === "undefined" ||
        !("startViewTransition" in document)
      ) {
        applyFallbackTransition(resolvedNewTheme, rawSetTheme);
        return;
      }

      isTransitioningRef.current = true;
      executeViewTransition(resolvedNewTheme, rawSetTheme, event, () => {
        isTransitioningRef.current = false;
      });
    },
    [theme, resolvedTheme, rawSetTheme],
  );

  return {
    ...nextThemes,
    setTheme: setThemeWithTransition,
    rawSetTheme,
  };
}
