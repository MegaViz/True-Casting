/**
 * @fileoverview Client route transition wrappers and entry motion containers.
 * Handles AnimatePresence page changes, spring layout shifts, and reduced-motion bypasses.
 */

"use client";

import { m, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import type React from "react";

// --- Route Transitions ---

interface RouteTransitionProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Lightweight, non-blocking route entrance transition for Next.js App Router
 * layouts. Keyed by pathname so every route change fades/slides in smoothly
 * without delaying navigation or trapping fixed/scroll containers.
 */
export function RouteTransition({ children, className }: RouteTransitionProps) {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion() ?? false;

  return (
    <m.div
      key={pathname}
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
      }
      className={className}
    >
      {children}
    </m.div>
  );
}
