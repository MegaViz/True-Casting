"use client";

import { useReducedMotion } from "framer-motion";
import type { LucideIcon as RawLucideIcon } from "lucide-react";
import {
  type ComponentType,
  type CSSProperties,
  type ForwardRefExoticComponent,
  forwardRef,
  type HTMLAttributes,
  type RefAttributes,
  type RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { cn } from "@/lib/utils";

export const ICON_SIZES = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  "2xl": 32,
} as const;

export type IconSize = keyof typeof ICON_SIZES;

export const ICON_COLOR_CLASSES = {
  inherit: "",
  current: "text-current",
  foreground: "text-foreground",
  muted: "text-muted-foreground",
  secondary: "text-text-secondary",
  primary: "text-primary",
  accent: "text-accent",
  spotlight: "text-spotlight",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
  info: "text-info",
} as const;

export type IconColor = keyof typeof ICON_COLOR_CLASSES;

export interface IconAnimationHandle {
  startAnimation: () => void;
  stopAnimation: () => void;
}

export interface AnimateIconComponentProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    | "color"
    | "onDrag"
    | "onDragStart"
    | "onDragEnd"
    | "onAnimationStart"
    | "onAnimationEnd"
    | "onAnimationIteration"
  > {
  size?: number;
  duration?: number;
  isAnimated?: boolean;
  color?: string;
}

export type AnimateIconComponent = ForwardRefExoticComponent<
  AnimateIconComponentProps & RefAttributes<IconAnimationHandle>
>;

export interface IconProps
  extends Omit<HTMLAttributes<HTMLSpanElement>, "color"> {
  /** Pixel size or design-token preset (`xs` 12px .. `2xl` 32px). */
  size?: IconSize | number | string;
  /** Design-token color name or CSS color value. Defaults to inheriting currentColor. */
  color?: IconColor | (string & {});
  /** Accessible label for meaningful icons. Omit for decorative icons (`aria-hidden="true"`). */
  label?: string;
  /** Enables hover/focus/active animation on interactive elements. Defaults to `true`. */
  animated?: boolean;
  /** Animation duration multiplier forwarded to AnimateIcons. */
  duration?: number;
  /** Optional stroke width override (kept consistent with AnimateIcons 2px default). */
  strokeWidth?: number | string;
  /** Compatibility flag for Lucide-style stroke width scaling. */
  absoluteStrokeWidth?: boolean;
}

const TAILWIND_SIZE = /(?:^|\s)(?:size|h|w)-(\d+(?:\.\d+)?)(?=\s|$)/;
const ARBITRARY_SIZE =
  /(?:^|\s)(?:size|h|w)-\[(\d+(?:\.\d+)?)(px|rem)\](?=\s|$)/;
const HAS_SIZE_CLASS = /(?:^|\s)(?:size|h|w)-(?:\d+|\[)/;
const INTERACTIVE_ANCESTOR_SELECTOR =
  'a, button, [role="button"], [role="tab"], [role="menuitem"]';

/** Rendered pixel size from a token preset, numeric `size`, or Tailwind size class. */
export function renderedIconSize(
  size: IconSize | number | string | undefined,
  className: string | undefined,
): number {
  if (className) {
    const arbitrary = className.match(ARBITRARY_SIZE);
    if (arbitrary) {
      const value = Number(arbitrary[1]);
      return arbitrary[2] === "rem" ? value * 16 : value;
    }
    const scale = className.match(TAILWIND_SIZE);
    if (scale) return Number(scale[1]) * 4;
  }
  if (typeof size === "string" && size in ICON_SIZES) {
    return ICON_SIZES[size as IconSize];
  }
  const numeric = Number(size);
  return size !== undefined && Number.isFinite(numeric) && numeric > 0
    ? numeric
    : 24;
}

function isTokenColor(color: string | undefined): color is IconColor {
  return Boolean(color && color in ICON_COLOR_CLASSES);
}

function resolveAccessibility(
  label: string | undefined,
  ariaLabel: string | undefined,
  ariaLabelledBy: string | undefined,
  ariaHidden: IconProps["aria-hidden"],
  role: string | undefined,
) {
  const accessibleLabel = label ?? ariaLabel;
  const hasExplicitRole = Boolean(
    role && role !== "presentation" && role !== "none",
  );
  const meaningful =
    ariaHidden !== true &&
    Boolean(accessibleLabel || ariaLabelledBy || hasExplicitRole);

  return {
    role: meaningful ? (role ?? "img") : undefined,
    "aria-label": meaningful ? accessibleLabel : undefined,
    "aria-labelledby": meaningful ? ariaLabelledBy : undefined,
    "aria-hidden": meaningful ? undefined : (true as const),
  };
}

function resolveIconStyle(
  resolvedSize: number,
  className: string | undefined,
  color: IconProps["color"],
  strokeWidth: IconProps["strokeWidth"],
  style: CSSProperties | undefined,
): CSSProperties | undefined {
  const hasSizeClass = Boolean(className && HAS_SIZE_CLASS.test(className));
  const next: CSSProperties = {};
  if (!hasSizeClass) {
    next.width = resolvedSize;
    next.height = resolvedSize;
  }
  if (color && !isTokenColor(color)) {
    next.color = color;
  }
  if (strokeWidth !== undefined) {
    (next as Record<string, string>)["--tc-icon-stroke"] = String(strokeWidth);
  }
  if (style) {
    Object.assign(next, style);
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

function useInteractiveAncestorAnimation(
  hostRef: RefObject<HTMLSpanElement | null>,
  canAnimate: boolean,
  start: () => void,
  stop: () => void,
) {
  useEffect(() => {
    if (!canAnimate) {
      stop();
      return;
    }
    const host = hostRef.current;
    const ancestor = host?.closest(INTERACTIVE_ANCESTOR_SELECTOR);
    if (!host || !ancestor || ancestor === host) return;

    ancestor.addEventListener("mouseenter", start, { passive: true });
    ancestor.addEventListener("mouseleave", stop, { passive: true });
    ancestor.addEventListener("focusin", start, { passive: true });
    ancestor.addEventListener("focusout", stop, { passive: true });
    ancestor.addEventListener("pointerdown", start, { passive: true });

    return () => {
      ancestor.removeEventListener("mouseenter", start);
      ancestor.removeEventListener("mouseleave", stop);
      ancestor.removeEventListener("focusin", start);
      ancestor.removeEventListener("focusout", stop);
      ancestor.removeEventListener("pointerdown", start);
    };
  }, [hostRef, canAnimate, start, stop]);
}

type IconKind = "animate" | "lucide";

interface SharedIconBaseProps extends IconProps {
  kind: IconKind;
  iconComponent: AnimateIconComponent | RawLucideIcon;
}

const SharedIconCore = forwardRef<IconAnimationHandle, SharedIconBaseProps>(
  (
    {
      kind,
      iconComponent,
      size,
      color,
      label,
      animated = true,
      duration,
      strokeWidth,
      absoluteStrokeWidth: _absoluteStrokeWidth,
      className,
      style,
      onMouseEnter,
      onMouseLeave,
      onFocus,
      onBlur,
      onPointerDown,
      "aria-label": ariaLabel,
      "aria-labelledby": ariaLabelledBy,
      "aria-hidden": ariaHidden,
      role,
      ...rest
    },
    ref,
  ) => {
    const reducedMotion = useReducedMotion() ?? false;
    const canAnimate = animated && !reducedMotion;

    const hostRef = useRef<HTMLSpanElement | null>(null);
    const animateRef = useRef<IconAnimationHandle | null>(null);

    const start = useCallback(() => {
      if (!canAnimate) return;
      if (kind === "animate") {
        animateRef.current?.startAnimation();
      } else if (hostRef.current) {
        hostRef.current.dataset.animating = "true";
      }
    }, [canAnimate, kind]);

    const stop = useCallback(() => {
      if (kind === "animate") {
        animateRef.current?.stopAnimation();
      } else if (hostRef.current) {
        delete hostRef.current.dataset.animating;
      }
    }, [kind]);

    useImperativeHandle(
      ref,
      () => ({
        startAnimation: start,
        stopAnimation: stop,
      }),
      [start, stop],
    );

    useInteractiveAncestorAnimation(hostRef, canAnimate, start, stop);

    const resolvedSize = renderedIconSize(size, className);
    const a11yProps = resolveAccessibility(
      label,
      ariaLabel,
      ariaLabelledBy,
      ariaHidden,
      role,
    );
    const mergedStyle = resolveIconStyle(
      resolvedSize,
      className,
      color,
      strokeWidth,
      style,
    );
    const colorClass = isTokenColor(color) ? ICON_COLOR_CLASSES[color] : "";

    const AnimateComp =
      kind === "animate" ? (iconComponent as AnimateIconComponent) : null;
    const LucideComp =
      kind === "lucide" ? (iconComponent as RawLucideIcon) : null;

    return (
      <span
        ref={hostRef}
        data-tc-icon=""
        data-tc-icon-kind={kind}
        data-custom-stroke={strokeWidth !== undefined ? "" : undefined}
        data-interactive={canAnimate ? "" : undefined}
        style={mergedStyle}
        className={cn(
          "inline-flex items-center justify-center shrink-0 leading-none select-none",
          colorClass,
          className,
        )}
        onMouseEnter={(e) => {
          start();
          onMouseEnter?.(e);
        }}
        onMouseLeave={(e) => {
          stop();
          onMouseLeave?.(e);
        }}
        onFocus={(e) => {
          start();
          onFocus?.(e);
        }}
        onBlur={(e) => {
          stop();
          onBlur?.(e);
        }}
        onPointerDown={(e) => {
          start();
          onPointerDown?.(e);
        }}
        {...a11yProps}
        {...rest}
      >
        {AnimateComp ? (
          <AnimateComp
            ref={animateRef}
            size={resolvedSize}
            duration={duration}
            isAnimated={canAnimate}
            aria-hidden="true"
            className="h-full w-full pointer-events-none"
          />
        ) : LucideComp ? (
          <LucideComp
            size={resolvedSize}
            strokeWidth={
              strokeWidth !== undefined ? Number(strokeWidth) || 2 : 2
            }
            aria-hidden="true"
            className="h-full w-full pointer-events-none"
          />
        ) : null}
      </span>
    );
  },
);
SharedIconCore.displayName = "SharedIconCore";

export interface WrapperIconProps extends IconProps {
  /** AnimateIcons or Lucide component to render through the shared wrapper. */
  icon: AnimateIconComponent | RawLucideIcon;
  /** Set true when passing a static `lucide-react` fallback icon. */
  fallback?: boolean;
}

/**
 * Unified Icon wrapper rendering AnimateIcons (primary) or Lucide (fallback)
 * with consistent sizing, Spotlight color tokens, accessibility attributes,
 * purposeful hover/focus/active motion, and `prefers-reduced-motion` support.
 */
export const Icon = forwardRef<IconAnimationHandle, WrapperIconProps>(
  ({ icon, fallback = false, ...props }, ref) => (
    <SharedIconCore
      ref={ref}
      kind={fallback ? "lucide" : "animate"}
      iconComponent={icon}
      {...props}
    />
  ),
);
Icon.displayName = "Icon";

export type IconComponent = ForwardRefExoticComponent<
  IconProps & RefAttributes<IconAnimationHandle>
>;

/** Creates a named icon component backed by an AnimateIcons component. */
export function wrapAnimateIcon(
  Component: AnimateIconComponent,
  displayName: string,
): IconComponent {
  const Wrapped = forwardRef<IconAnimationHandle, IconProps>((props, ref) => (
    <SharedIconCore
      ref={ref}
      kind="animate"
      iconComponent={Component}
      {...props}
    />
  ));
  Wrapped.displayName = displayName;
  return Wrapped;
}

/** Creates a named icon component backed by a `lucide-react` fallback icon. */
export function wrapLucideIcon(
  Component: RawLucideIcon,
  displayName: string,
): IconComponent {
  const Wrapped = forwardRef<IconAnimationHandle, IconProps>((props, ref) => (
    <SharedIconCore
      ref={ref}
      kind="lucide"
      iconComponent={Component}
      {...props}
    />
  ));
  Wrapped.displayName = displayName;
  return Wrapped;
}

export type IconType = ComponentType<IconProps>;
