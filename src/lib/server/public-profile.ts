/**
 * Loads a public profile for `/@handle` (served by `/u/[handle]`) and
 * `/c/[handle]`. Retired handles, other letter cases and the wrong prefix
 * (a company handle under `/@`) all redirect permanently to the canonical URL.
 */
import type { Route } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import type { PublicProfile } from "@/lib/api/types";
import {
  isHandleShaped,
  normalizeHandle,
  type ProfileKind,
  profilePath,
} from "@/lib/profile-urls";
import { getPublicProfile } from "@/lib/server/public-api";

export type LiveProfile = Extract<PublicProfile, { status: "live" }>;

export const loadPublicProfile = cache(
  async (kind: ProfileKind, segment: string): Promise<LiveProfile> => {
    const handle = normalizeHandle(segment);
    if (!isHandleShaped(handle)) notFound();
    const result = await getPublicProfile(handle);
    if (!result) throw new Error("Public profile data unavailable");
    if ("notFound" in result) notFound();
    const profile = result.data;
    if (
      profile.status === "moved" ||
      profile.type !== kind ||
      profile.handle !== segment
    )
      permanentRedirect(profilePath(profile.type, profile.handle) as Route);
    return profile;
  },
);

export const FOLLOWER_TIERS: Record<string, string> = {
  NANO: "Nano creator (under 10K followers)",
  MICRO: "Micro creator (10K–100K followers)",
  MID: "Mid-tier creator (100K–500K followers)",
  MACRO: "Macro creator (500K–1M followers)",
  MEGA: "Mega creator (1M+ followers)",
};
