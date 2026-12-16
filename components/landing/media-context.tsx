"use client";

import { createContext, useContext } from "react";
import type { LandingMediaId } from "@/lib/landing/media";
import type {
  ResolvedMediaAsset,
  ResolvedMediaMap,
} from "@/lib/landing/media-scanner";

const LandingMediaContext = createContext<ResolvedMediaMap>({});

export function LandingMediaProvider({
  mediaMap,
  children,
}: {
  mediaMap: ResolvedMediaMap;
  children: React.ReactNode;
}) {
  return (
    <LandingMediaContext.Provider value={mediaMap}>
      {children}
    </LandingMediaContext.Provider>
  );
}

export function useLandingMedia(
  id: LandingMediaId,
): ResolvedMediaAsset | undefined {
  const map = useContext(LandingMediaContext);
  return map[id];
}
