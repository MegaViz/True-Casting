"use client";

import { createContext, useContext } from "react";
import type { LandingMediaId } from "@/app/(landing)/utils/media";
import type {
  ResolvedMediaAsset,
  ResolvedMediaMap,
} from "@/app/(landing)/utils/media-scanner";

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
