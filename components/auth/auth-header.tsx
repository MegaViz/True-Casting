import type React from "react";
import { cn } from "@/lib/utils";

interface AuthHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  eyebrow?: string;
  align?: "left" | "center";
  className?: string;
}

export function AuthHeader({
  title,
  subtitle,
  eyebrow,
  align = "left",
  className,
}: AuthHeaderProps) {
  const isCentered = align === "center";

  return (
    <div
      className={cn(
        "mb-6",
        isCentered ? "text-center" : "text-left",
        className,
      )}
    >
      {eyebrow && (
        <p
          className={cn(
            "mb-2.5 inline-flex items-center gap-2 text-xs font-semibold text-accent-text",
            isCentered && "justify-center",
          )}
        >
          <span aria-hidden className="h-px w-4 bg-accent" />
          <span>{eyebrow}</span>
        </p>
      )}
      <h1 className="font-display text-[1.75rem] font-bold leading-[1.15] tracking-[-0.025em] text-foreground text-balance">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {subtitle}
        </p>
      )}
    </div>
  );
}
