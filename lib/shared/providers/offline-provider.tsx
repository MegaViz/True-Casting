"use client";

/**
 * App-wide offline/online status provider. Wraps useOfflineDetection in
 * context so any component can read connectivity state.
 */
import { createContext, type ReactNode, useContext } from "react";
import {
  type NetworkStatus,
  type OfflineDetectionOptions,
  useOfflineDetection,
} from "@/lib/shared/hooks/use-offline-detection";

const OfflineContext = createContext<NetworkStatus | undefined>(undefined);

export function OfflineProvider({
  children,
  options = {},
}: {
  children: ReactNode;
  options?: OfflineDetectionOptions;
}) {
  const networkStatus = useOfflineDetection(options);
  return (
    <OfflineContext.Provider value={networkStatus}>
      {children}
    </OfflineContext.Provider>
  );
}

/**
 * Hook to access offline context
 *
 * @throws Error if used outside of OfflineProvider
 */
export function useOfflineContext(): NetworkStatus {
  const context = useContext(OfflineContext);

  if (context === undefined) {
    throw new Error("useOfflineContext must be used within an OfflineProvider");
  }

  return context;
}
