/**
 * @fileoverview Floating network status banner indicating connection drop and automatic recovery with pulse animations.
 */

"use client";

import { Wifi, WifiOff } from "@/components/ui/icons";
import { useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { useOfflineContext } from "@/lib/shared/providers/offline-provider";
import { cn } from "@/lib/utils";

/** Floating toast indicator alerting the user when network connectivity is lost or restored. */
export function OfflineIndicator() {
  const { isOnline } = useOfflineContext();
  const [showOnlineMessage, setShowOnlineMessage] = useState(false);
  const [hasBeenOffline, setHasBeenOffline] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setHasBeenOffline(true);
    }
  }, [isOnline]);

  useEffect(() => {
    if (isOnline && hasBeenOffline) {
      setShowOnlineMessage(true);
      const timer = setTimeout(() => {
        setShowOnlineMessage(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [isOnline, hasBeenOffline]);

  if (isOnline && !showOnlineMessage) return null;

  return (
    <AnimatePresence mode="wait">
      {(!isOnline || showOnlineMessage) && (
        <m.div
          initial={{ y: -50, x: "-50%", opacity: 0 }}
          animate={{ y: 0, x: "-50%", opacity: 1 }}
          exit={{ y: -50, x: "-50%", opacity: 0 }}
          transition={{ type: "spring", stiffness: 350, damping: 25 }}
          className={cn(
            "fixed top-4 left-1/2 -translate-x-1/2 z-[99999]",
            "flex items-center gap-2.5 px-3.5 py-1.5 rounded-full shadow-lg border backdrop-blur-md transition-all duration-300",
            isOnline
              ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-500/40 dark:text-emerald-300"
              : "bg-rose-500/10 border-rose-500/25 text-rose-800 dark:bg-rose-950/20 dark:border-rose-500/40 dark:text-rose-300",
          )}
        >
          {/* Signal Indicator Container with Pulsing concentric waves */}
          <div className="relative flex items-center justify-center w-5 h-5 shrink-0">
            {/* Wave 1 */}
            <m.div
              className={cn(
                "absolute inset-0 rounded-full opacity-0",
                isOnline ? "bg-emerald-500/30" : "bg-rose-500/30",
              )}
              animate={{
                scale: [1, 2.2],
                opacity: [0.6, 0],
              }}
              transition={{
                repeat: Infinity,
                duration: 2,
                ease: "easeOut",
              }}
            />
            {/* Wave 2 */}
            <m.div
              className={cn(
                "absolute inset-0 rounded-full opacity-0",
                isOnline ? "bg-emerald-500/30" : "bg-rose-500/30",
              )}
              animate={{
                scale: [1, 2.2],
                opacity: [0.6, 0],
              }}
              transition={{
                repeat: Infinity,
                duration: 2,
                delay: 1,
                ease: "easeOut",
              }}
            />

            {/* Central icon */}
            <div className="relative z-10 flex items-center justify-center w-4 h-4 rounded-full">
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              )}
            </div>
          </div>

          {/* Status Text */}
          <div className="flex items-center gap-1.5 select-none pr-0.5">
            <span className="text-xs font-semibold tracking-wide">
              {isOnline ? "Back Online" : "Offline"}
            </span>

            {!isOnline && (
              <>
                <span className="w-1 h-1 rounded-full bg-rose-400 dark:bg-rose-600" />
                <span className="text-[11px] text-rose-600/80 dark:text-rose-400/80 font-medium animate-pulse">
                  Connecting...
                </span>
              </>
            )}
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
