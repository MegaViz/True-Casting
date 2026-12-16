"use client";

import { AlertTriangle } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/** Icon in a rounded tile, used as the illustration on error screens. */
export const MASCOTS = {
  notFound: AlertTriangle,
};

export type MascotName = keyof typeof MASCOTS;

/** Preset display widths/heights for the icon container. */
const SIZE_CLASSES = {
  xs: "w-10 h-10 p-2",
  sm: "w-16 h-16 sm:w-20 sm:h-20 p-3.5",
  md: "w-24 h-24 sm:w-28 sm:h-28 p-5",
  lg: "w-32 h-32 sm:w-36 sm:h-36 p-6",
  xl: "w-40 h-40 sm:w-44 sm:h-44 p-8",
} as const;

export interface MascotProps {
  name: MascotName;
  /** Preset display width. Defaults to "md". Ignored if `className` sets a width. */
  size?: keyof typeof SIZE_CLASSES;
  /** Accessible label. Defaults to "" (decorative). */
  alt?: string;
  className?: string;
  priority?: boolean;
}

export function Mascot({
  name,
  size = "md",
  alt = "",
  className,
  priority,
  ...props
}: MascotProps) {
  const IconComponent = MASCOTS[name];

  return (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-lg bg-surface-2 select-none aspect-square shrink-0",
        !className?.includes("w-") && SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      <IconComponent
        className={cn(
          "h-full w-full text-text-secondary transition-transform duration-300 hover:scale-110",
        )}
      />
    </div>
  );
}
