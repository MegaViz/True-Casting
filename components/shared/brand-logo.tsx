import Image from "next/image";
import { project } from "@/config/project";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  height: number;
  mark?: boolean;
  alt?: string;
  className?: string;
  eager?: boolean;
  /** Force light-on-dark ("dark") or dark-on-light ("light") styling, or follow theme ("auto"). */
  tone?: "auto" | "light" | "dark";
}

const TEXT_COLOR: Record<NonNullable<BrandLogoProps["tone"]>, string> = {
  dark: "text-[#F7F3EF]",
  light: "text-[#16121C]",
  auto: "text-foreground",
};

function BrandMark({
  height,
  alt,
  loading,
  tone,
  className,
}: {
  height: number;
  alt: string;
  loading: "eager" | "lazy";
  tone: "auto" | "light" | "dark";
  className?: string;
}) {
  if (tone !== "auto") {
    const src = tone === "dark" ? project.logos.dark : project.logos.light;
    return (
      <Image
        alt={alt}
        src={src}
        height={height}
        width={height}
        loading={loading}
        className={cn("shrink-0", className)}
      />
    );
  }
  return (
    <>
      <Image
        alt={alt}
        src={project.logos.light}
        height={height}
        width={height}
        loading={loading}
        className={cn("shrink-0 dark:hidden", className)}
      />
      <Image
        alt={alt}
        src={project.logos.dark}
        height={height}
        width={height}
        loading={loading}
        className={cn("hidden shrink-0 dark:block", className)}
      />
    </>
  );
}

export function BrandLogo({
  height,
  mark = false,
  alt = project.name,
  className,
  eager = false,
  tone = "auto",
}: BrandLogoProps) {
  const loading = eager ? "eager" : "lazy";
  const markNode = (
    <BrandMark
      height={height}
      alt={mark ? alt : ""}
      loading={loading}
      tone={tone}
      className={mark ? className : undefined}
    />
  );

  if (mark) return markNode;

  return (
    <span className={cn("inline-flex items-center gap-2 shrink-0", className)}>
      {markNode}
      <span
        className={cn(
          "font-display font-bold tracking-[-0.025em] leading-none whitespace-nowrap",
          TEXT_COLOR[tone],
        )}
        style={{ fontSize: `${Math.round(height * 0.72)}px` }}
      >
        {project.name}
      </span>
    </span>
  );
}
