"use client";

/**
 * LandingMedia: unified renderer for every IMG-* slot in docs/LANDING_REDESIGN.md.
 * - If the user has dropped the image into public/images/landing/<page>/<slug>.<ext>,
 *   renders next/image with proper width, height, sizes, alt, and preload.
 * - For illustrations without a file on disk yet, renders built-in vector art.
 * - For photo slots without a file on disk yet, renders a clean, zero-CLS Studio Artboard Frame
 *   showing the exact slot ID and target path so nothing ever looks broken.
 */
import Image from "next/image";
import { EditorialIllustration } from "@/app/(landing)/components/editorial-illustrations";
import { useLandingMedia } from "@/app/(landing)/components/media-context";
import {
  LANDING_MEDIA,
  type LandingMediaId,
} from "@/app/(landing)/utils/media";
import { Film } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

interface LandingMediaProps {
  id: LandingMediaId;
  className?: string;
  imageClassName?: string;
  preload?: boolean;
  sizes?: string;
  /** "frame" locks aspect ratio; "backdrop" fills parent container behind content. */
  variant?: "frame" | "backdrop";
  aspectClassName?: string;
  /** Forces the dark-surface illustration variant on sections that are always dark (e.g. .tc-velvet). */
  onDark?: boolean;
}

const RATIO_CLASS: Record<string, string> = {
  "4:5": "aspect-[4/5]",
  "3:2": "aspect-[3/2]",
  "16:9": "aspect-video",
  "21:9": "aspect-[21/9]",
  "4:3": "aspect-[4/3]",
  "1:1": "aspect-square",
};

const PORTRAIT_RATIOS = new Set(["4:5", "1:1"]);

function getObjectFitClass(isIllustration: boolean, ratio: string): string {
  if (isIllustration) return "object-contain";
  return PORTRAIT_RATIOS.has(ratio)
    ? "object-cover object-top"
    : "object-cover object-center";
}

function BackdropMedia({
  spec,
  resolved,
  preload,
  sizes,
  className,
  imageClassName,
}: {
  spec: (typeof LANDING_MEDIA)[LandingMediaId];
  resolved: NonNullable<ReturnType<typeof useLandingMedia>> | undefined;
  preload: boolean;
  sizes: string;
  className?: string;
  imageClassName?: string;
}) {
  if (resolved) {
    return (
      <Image
        src={resolved.src}
        alt={spec.alt}
        fill
        preload={preload}
        sizes={sizes}
        unoptimized={resolved.src.endsWith(".svg")}
        className={cn("object-cover", imageClassName)}
      />
    );
  }
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 bg-surface-raised",
        className,
      )}
    />
  );
}

function ResolvedMediaFrame({
  spec,
  resolved,
  ratioCls,
  className,
  imageClassName,
  preload,
  sizes,
  onDark,
}: {
  spec: (typeof LANDING_MEDIA)[LandingMediaId];
  resolved: NonNullable<ReturnType<typeof useLandingMedia>>;
  ratioCls: string;
  className?: string;
  imageClassName?: string;
  preload: boolean;
  sizes: string;
  onDark: boolean;
}) {
  const isSvg = resolved.src.endsWith(".svg");
  const isIllustration = spec.type === "illustration" || isSvg;
  const defaultObjectCls = getObjectFitClass(isIllustration, spec.ratio);
  const frameCls = cn(
    "relative overflow-hidden rounded-[24px]",
    isIllustration &&
      cn(
        "flex items-center justify-center border p-4 sm:p-5",
        onDark
          ? "border-white/15 bg-white/[0.04]"
          : "border-border/60 bg-surface-raised/60",
      ),
    ratioCls,
    className,
  );

  if (resolved.darkSrc && onDark) {
    return (
      <div className={frameCls}>
        <Image
          src={resolved.darkSrc}
          alt={spec.alt}
          width={spec.width}
          height={spec.height}
          preload={preload}
          sizes={sizes}
          unoptimized={resolved.darkSrc.endsWith(".svg")}
          className={cn("h-full w-full", defaultObjectCls, imageClassName)}
        />
      </div>
    );
  }

  if (resolved.darkSrc) {
    return (
      <div className={frameCls}>
        <Image
          src={resolved.src}
          alt={spec.alt}
          width={spec.width}
          height={spec.height}
          preload={preload}
          sizes={sizes}
          unoptimized={isSvg}
          className={cn(
            "h-full w-full dark:hidden",
            defaultObjectCls,
            imageClassName,
          )}
        />
        <Image
          src={resolved.darkSrc}
          alt={spec.alt}
          width={spec.width}
          height={spec.height}
          // One preload per slot: the light image carries it.
          preload={false}
          sizes={sizes}
          unoptimized={resolved.darkSrc.endsWith(".svg")}
          className={cn(
            "hidden h-full w-full dark:block",
            defaultObjectCls,
            imageClassName,
          )}
        />
      </div>
    );
  }

  return (
    <div className={frameCls}>
      <Image
        src={resolved.src}
        alt={spec.alt}
        width={spec.width}
        height={spec.height}
        preload={preload}
        sizes={sizes}
        unoptimized={isSvg}
        className={cn("h-full w-full", defaultObjectCls, imageClassName)}
      />
    </div>
  );
}

export function LandingMedia({
  id,
  className,
  imageClassName,
  preload = false,
  sizes = "(max-width: 768px) 100vw, 50vw",
  variant = "frame",
  aspectClassName,
  onDark = false,
}: LandingMediaProps) {
  const spec = LANDING_MEDIA[id];
  const resolved = useLandingMedia(id);

  if (variant === "backdrop") {
    return (
      <BackdropMedia
        spec={spec}
        resolved={resolved}
        preload={preload}
        sizes={sizes}
        className={className}
        imageClassName={imageClassName}
      />
    );
  }

  const ratioCls = aspectClassName ?? RATIO_CLASS[spec.ratio] ?? "aspect-[3/2]";

  if (resolved) {
    return (
      <ResolvedMediaFrame
        spec={spec}
        resolved={resolved}
        ratioCls={ratioCls}
        className={className}
        imageClassName={imageClassName}
        preload={preload}
        sizes={sizes}
        onDark={onDark}
      />
    );
  }

  if (spec.type === "illustration") {
    return (
      <div
        role="img"
        aria-label={spec.alt}
        className={cn(
          "relative flex items-center justify-center overflow-hidden rounded-[24px] border border-border/60 bg-surface-raised/60 p-6",
          ratioCls,
          className,
        )}
      >
        <EditorialIllustration id={id} />
      </div>
    );
  }

  // Studio Artboard Frame for photo slots before user drops raster images
  return (
    <div
      role="img"
      aria-label={spec.alt}
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-[24px] border border-border/70 bg-surface-raised p-5 sm:p-7",
        ratioCls,
        className,
      )}
    >
      {/* Minimal viewfinder corner registration marks */}
      <span
        aria-hidden
        className="pointer-events-none absolute left-4 top-4 h-3 w-3 border-l border-t border-foreground/20"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-4 top-4 h-3 w-3 border-r border-t border-foreground/20"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-4 left-4 h-3 w-3 border-b border-l border-foreground/20"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-4 right-4 h-3 w-3 border-b border-r border-foreground/20"
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/80 px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground backdrop-blur-xs">
          <Film className="h-3 w-3 text-accent" />
          {spec.id}
        </span>
        <span className="font-mono text-[11px] text-muted-foreground/80">
          {spec.ratio} · {spec.width}×{spec.height}
        </span>
      </div>

      <div className="relative z-10 mt-auto space-y-1.5 pt-6">
        <p className="max-w-sm text-sm font-medium leading-snug text-foreground/90">
          {spec.scene}
        </p>
        <p className="truncate font-mono text-[11px] text-muted-foreground/75">
          public{spec.defaultSrc}
        </p>
      </div>
    </div>
  );
}
