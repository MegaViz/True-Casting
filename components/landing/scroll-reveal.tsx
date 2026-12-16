/**
 * Scroll-reveal helpers for the marketing site (no client JS of their own:
 * MotionRoot in motion.tsx flips `data-in` when an element enters the viewport).
 * Variants and the reduced-motion fallback live in app/(landing)/landing.css.
 */
import {
  Children,
  type CSSProperties,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

export type RevealVariant = "up" | "fade" | "clip" | "scale" | "stagger";

interface RevealProps {
  children: ReactNode;
  className?: string;
  /** Delay in ms before this element starts moving. */
  delay?: number;
  variant?: RevealVariant;
}

/** Fades and rises its children in once scrolled into view. */
export function Reveal({
  children,
  className,
  delay = 0,
  variant = "up",
}: RevealProps) {
  return (
    <div
      data-reveal={variant}
      className={className}
      style={delay ? ({ "--d": `${delay}ms` } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

/**
 * Wraps every word of a heading in a mask so the words can rise in one after
 * another. Nested elements (accent spans, line breaks) keep their markup.
 */
export function splitWords(
  node: ReactNode,
  counter: { n: number } = { n: 0 },
): ReactNode {
  if (typeof node === "string") {
    return node.split(/(\s+)/).map((part, i) => {
      if (!part) return null;
      if (/^\s+$/.test(part)) return part;
      const index = counter.n++;
      return (
        <span key={i} className="tc-w">
          <span style={{ "--w": index } as CSSProperties}>{part}</span>
        </span>
      );
    });
  }
  if (typeof node === "number") return splitWords(String(node), counter);
  if (Array.isArray(node)) {
    return Children.map(node, (child) => splitWords(child, counter));
  }
  if (isValidElement<{ children?: ReactNode }>(node) && node.props.children) {
    return cloneElement(
      node as ReactElement<{ children?: ReactNode }>,
      undefined,
      splitWords(node.props.children, counter),
    );
  }
  return node;
}

/** Heading text whose words rise in on scroll (`auto` plays on first paint instead). */
export function RevealWords({
  children,
  className,
  auto = false,
}: {
  children: ReactNode;
  className?: string;
  auto?: boolean;
}) {
  return (
    <span
      data-reveal={auto ? undefined : "words"}
      data-reveal-auto={auto ? "" : undefined}
      className={cn("tc-words", className)}
    >
      {splitWords(children)}
    </span>
  );
}
