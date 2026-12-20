"use client";

/**
 * NameAvatar: user avatar with initials fallback. Styling priority is
 * role-based tint, then explicit backgroundColor, then a deterministic
 * gradient hashed from the name.
 */

import { useEffect, useState } from "react";
import { cn, generateInitials } from "@/lib/utils";

import type { UserRole } from "@/types";

export interface NameAvatarProps {
  name?: string;
  src?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  backgroundColor?: string;
  textColor?: string;
  className?: string;
  fallbackInitials?: string;
  variant?: "circle" | "rounded" | "square";
  role?: UserRole;
}

// Size configurations
const sizeConfig = {
  xs: {
    container: "w-6 h-6",
    text: "text-xs",
    fontSize: "10px",
  },
  sm: {
    container: "w-8 h-8",
    text: "text-sm",
    fontSize: "12px",
  },
  md: {
    container: "w-10 h-10",
    text: "text-base",
    fontSize: "14px",
  },
  lg: {
    container: "w-12 h-12",
    text: "text-lg",
    fontSize: "16px",
  },
  xl: {
    container: "w-16 h-16",
    text: "text-xl",
    fontSize: "20px",
  },
  "2xl": {
    container: "w-20 h-20",
    text: "text-2xl",
    fontSize: "24px",
  },
};

// Variant configurations
const variantConfig = {
  circle: "rounded-full",
  rounded: "rounded-lg",
  square: "rounded-none",
};

import { useTheme } from "next-themes";

// Role-based subtle styles configurations
const roleStyles: Record<
  string,
  {
    bg: string;
    border: string;
    text: string;
    bgDark: string;
    borderDark: string;
    textDark: string;
  }
> = {
  "Super Admin": {
    bg: "bg-red-50",
    border: "border-red-200",
    text: "text-red-700",
    bgDark: "dark:bg-red-900/25",
    borderDark: "dark:border-red-700",
    textDark: "dark:text-red-300",
  },
  Admin: {
    bg: "bg-red-50",
    border: "border-red-200",
    text: "text-red-700",
    bgDark: "dark:bg-red-900/25",
    borderDark: "dark:border-red-700",
    textDark: "dark:text-red-300",
  },
  Manager: {
    bg: "bg-blue-50",
    border: "border-blue-200",
    text: "text-blue-700",
    bgDark: "dark:bg-blue-900/25",
    borderDark: "dark:border-blue-700",
    textDark: "dark:text-blue-300",
  },
  Support: {
    bg: "bg-slate-50",
    border: "border-slate-200",
    text: "text-slate-700",
    bgDark: "dark:bg-slate-900/25",
    borderDark: "dark:border-slate-700",
    textDark: "dark:text-slate-300",
  },
  Member: {
    bg: "bg-green-50",
    border: "border-green-200",
    text: "text-green-700",
    bgDark: "dark:bg-green-900/25",
    borderDark: "dark:border-green-700",
    textDark: "dark:text-green-300",
  },
  member: {
    bg: "bg-green-50",
    border: "border-green-200",
    text: "text-green-700",
    bgDark: "dark:bg-green-900/25",
    borderDark: "dark:border-green-700",
    textDark: "dark:text-green-300",
  },
};

// Flat brand palette for non-role avatars
const defaultGradients = [
  { gradient: "bg-accent", text: "#ffffff" },
  { gradient: "bg-[#16121C]", text: "#ffffff" },
  { gradient: "bg-[#F2A93B]", text: "#16121C" },
  { gradient: "bg-[#6F6878]", text: "#ffffff" },
];

/**
 * Extracts initials from a full name.
 * Delegates to the shared `generateInitials` helper in lib/utils.
 */
const getInitials = generateInitials;

/**
 * Generates a consistent gradient based on the name
 * @param name - Name to generate gradient for
 * @returns Gradient object with gradient class and text color
 */
function getGradientFromName(name: string): { gradient: string; text: string } {
  if (!name) {
    return defaultGradients[0];
  }

  // Simple hash function to get consistent gradient
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }

  const index = Math.abs(hash) % defaultGradients.length;
  return defaultGradients[index];
}

export function NameAvatar({
  name = "",
  src,
  size = "md",
  backgroundColor,
  textColor,
  className,
  fallbackInitials = "U",
  variant = "circle",
  role,
}: NameAvatarProps) {
  const initials = getInitials(name) || fallbackInitials;
  const sizeClasses = sizeConfig[size];
  const variantClass = variantConfig[variant];

  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [imgError, setImgError] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: retry the image when the source changes
  useEffect(() => {
    setImgError(false);
  }, [src]);

  const showImage = Boolean(src) && !imgError;

  // Determine styling - prioritize role-based styles, then custom colors, then generated gradients
  let appearanceClasses = "";
  let borderClasses = "";
  let txtColor = textColor;
  let customStyles = {};

  if (role && roleStyles[role]) {
    // Use role-based subtle style
    const style = roleStyles[role];
    appearanceClasses = `${style.bg} ${style.bgDark}`;
    borderClasses = `border ${style.border} ${style.borderDark}`;
    txtColor = txtColor || (isDark ? undefined : undefined); // We'll use classes for text color instead
    appearanceClasses += ` ${style.text} ${style.textDark}`;
  } else if (backgroundColor) {
    // Use custom background color (fallback for non-gradient)
    appearanceClasses = "";
    borderClasses = "border-dashed border-zinc300 dark:border-zinc600";
    txtColor = txtColor || "#ffffff";
    customStyles = { backgroundColor };
  } else {
    // Generate gradient from name
    const generatedGradient = getGradientFromName(name);
    appearanceClasses = generatedGradient.gradient;
    borderClasses = "border-dashed border-zinc300 dark:border-zinc600";
    txtColor = txtColor || generatedGradient.text;
  }

  return (
    <div
      className={cn(
        "relative inline-flex",
        sizeClasses.container,
        variantClass,
        className,
      )}
      title={name || "User"}
    >
      <div
        className={cn(
          "flex items-center justify-center font-semibold select-none",
          "transition-all duration-300",
          "relative overflow-hidden",
          "w-full h-full",
          "border-2",
          sizeClasses.text,
          variantClass,
          !showImage && appearanceClasses,
          !showImage && borderClasses,
          !showImage &&
            !appearanceClasses &&
            backgroundColor &&
            "bg-opacity-100",
          showImage && "bg-secondary dark:bg-accent border-border", // Background for image
        )}
        style={{
          ...customStyles,
          ...(txtColor && !appearanceClasses.includes("text-") && !showImage
            ? { color: txtColor }
            : {}),
          fontSize: sizeClasses.fontSize,
        }}
      >
        {/* Render Image if src provided and loaded */}
        {showImage ? (
          <img
            src={src}
            alt={name || "Avatar"}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <>
            {/* Gradient overlay for depth */}
            {role && <div className="absolute inset-0 pointer-events-none" />}
            <span className="relative z-10 font-bold leading-none tracking-tight">
              {initials}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
