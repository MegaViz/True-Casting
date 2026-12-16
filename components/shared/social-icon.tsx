"use client";

import {
  BehanceSocial,
  DribbbleSocial,
  FacebookSocial,
  GithubSocial,
  Globe,
  type IconComponent,
  InstagramSocial,
  LinkedinSocial,
  PinterestSocial,
  SnapchatSocial,
  SpotifySocial,
  ThreadsSocial,
  TiktokSocial,
  TwitchSocial,
  TwitterSocial,
  Video,
  YoutubeSocial,
} from "@/components/ui/icons";
import type { ExtendedSocialPlatform } from "@/lib/social-links";
import { cn } from "@/lib/utils";

const PLATFORM_STYLES: Record<
  ExtendedSocialPlatform,
  {
    badge: string;
    iconColor: string;
    Icon: IconComponent;
  }
> = {
  INSTAGRAM: {
    badge:
      "bg-pink-500/10 text-pink-600 border-pink-500/20 dark:bg-pink-500/15 dark:text-pink-400 dark:border-pink-500/25",
    iconColor: "text-pink-600 dark:text-pink-400",
    Icon: InstagramSocial,
  },
  YOUTUBE: {
    badge:
      "bg-red-500/10 text-red-600 border-red-500/20 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/25",
    iconColor: "text-red-600 dark:text-red-400",
    Icon: YoutubeSocial,
  },
  FACEBOOK: {
    badge:
      "bg-blue-500/10 text-blue-600 border-blue-500/20 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/25",
    iconColor: "text-blue-600 dark:text-blue-400",
    Icon: FacebookSocial,
  },
  X: {
    badge:
      "bg-zinc-500/10 text-foreground border-zinc-500/20 dark:bg-zinc-400/15 dark:border-zinc-400/25",
    iconColor: "text-foreground",
    Icon: TwitterSocial,
  },
  LINKEDIN: {
    badge:
      "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/25",
    iconColor: "text-sky-700 dark:text-sky-400",
    Icon: LinkedinSocial,
  },
  TIKTOK: {
    badge:
      "bg-fuchsia-500/10 text-fuchsia-600 border-fuchsia-500/20 dark:bg-fuchsia-500/15 dark:text-fuchsia-400 dark:border-fuchsia-500/25",
    iconColor: "text-fuchsia-600 dark:text-fuchsia-400",
    Icon: TiktokSocial,
  },
  THREADS: {
    badge:
      "bg-zinc-500/10 text-foreground border-zinc-500/20 dark:bg-zinc-400/15 dark:border-zinc-400/25",
    iconColor: "text-foreground",
    Icon: ThreadsSocial,
  },
  SNAPCHAT: {
    badge:
      "bg-amber-400/15 text-amber-700 border-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/25",
    iconColor: "text-amber-600 dark:text-amber-300",
    Icon: SnapchatSocial,
  },
  PINTEREST: {
    badge:
      "bg-rose-500/10 text-rose-600 border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/25",
    iconColor: "text-rose-600 dark:text-rose-400",
    Icon: PinterestSocial,
  },
  TWITCH: {
    badge:
      "bg-purple-500/10 text-purple-600 border-purple-500/20 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/25",
    iconColor: "text-purple-600 dark:text-purple-400",
    Icon: TwitchSocial,
  },
  SPOTIFY: {
    badge:
      "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/25",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    Icon: SpotifySocial,
  },
  GITHUB: {
    badge:
      "bg-zinc-500/10 text-foreground border-zinc-500/20 dark:bg-zinc-400/15 dark:border-zinc-400/25",
    iconColor: "text-foreground",
    Icon: GithubSocial,
  },
  BEHANCE: {
    badge:
      "bg-indigo-500/10 text-indigo-600 border-indigo-500/20 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/25",
    iconColor: "text-indigo-600 dark:text-indigo-400",
    Icon: BehanceSocial,
  },
  DRIBBBLE: {
    badge:
      "bg-pink-500/10 text-pink-600 border-pink-500/20 dark:bg-pink-500/15 dark:text-pink-400 dark:border-pink-500/25",
    iconColor: "text-pink-600 dark:text-pink-400",
    Icon: DribbbleSocial,
  },
  VIMEO: {
    badge:
      "bg-cyan-500/10 text-cyan-700 border-cyan-500/20 dark:bg-cyan-500/15 dark:text-cyan-400 dark:border-cyan-500/25",
    iconColor: "text-cyan-700 dark:text-cyan-400",
    Icon: Video,
  },
  OTHER: {
    badge: "bg-muted text-muted-foreground border-border",
    iconColor: "text-muted-foreground",
    Icon: Globe,
  },
};

/** Platform icon inside a soft tinted badge, or bare icon when `bare` is true. */
export function SocialPlatformIcon({
  platform,
  className,
  iconClassName,
  bare = false,
}: {
  platform: ExtendedSocialPlatform;
  className?: string;
  iconClassName?: string;
  bare?: boolean;
}) {
  const { badge, iconColor, Icon } = PLATFORM_STYLES[platform];
  if (bare) {
    return <Icon className={cn("h-4 w-4 shrink-0", iconColor, className)} />;
  }
  return (
    <span
      className={cn(
        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
        badge,
        className,
      )}
    >
      <Icon className={cn("h-3.5 w-3.5", iconClassName)} />
    </span>
  );
}
