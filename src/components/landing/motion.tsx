"use client";

/**
 * Marketing-site motion layer. One observer reveals every `[data-reveal]`
 * element once it scrolls into view (variants live in landing.css), so server
 * and client components opt in with a plain attribute. Content already on
 * screen is never hidden, and reduced motion keeps everything static in CSS.
 */
import { usePathname } from "next/navigation";
import { type CSSProperties, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const SCROLLER_ID = "landing-scroll-container";

export function MotionRoot() {
  const pathname = usePathname();
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-observe the new page's elements on every route change
  useEffect(() => {
    const root = document.getElementById(SCROLLER_ID);
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-in", "");
          observer.unobserve(entry.target);
        }
      },
      // Threshold 0 so blocks taller than the viewport still trigger.
      { threshold: 0, rootMargin: "0px 0px -8% 0px" },
    );

    // Per run, so a re-run (dev double effects, navigation) re-observes what is still hidden.
    const seen = new WeakSet<Element>();
    const scan = () => {
      const fold = window.innerHeight * 0.92;
      for (const el of root.querySelectorAll<HTMLElement>(
        "[data-reveal]:not([data-in])",
      )) {
        if (seen.has(el)) continue;
        seen.add(el);
        if (
          !el.hasAttribute("data-armed") &&
          el.getBoundingClientRect().top < fold
        ) {
          el.setAttribute("data-in", "");
          continue;
        }
        el.setAttribute("data-armed", "");
        observer.observe(el);
      }
    };

    let frame = 0;
    const mutations = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(scan);
    });

    scan();
    mutations.observe(root, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      observer.disconnect();
    };
  }, [pathname]);

  return null;
}

/**
 * A statement that lights up word by word as it scrolls through the viewport.
 * Pass plain text; the full sentence stays in the DOM for readers and crawlers.
 */
export function ScrubText({
  text,
  className,
  as: Tag = "p",
}: {
  text: string;
  className?: string;
  as?: "p" | "h2" | "h3";
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const words = text.split(/\s+/);

  useEffect(() => {
    const el = ref.current;
    const scroller = document.getElementById(SCROLLER_ID);
    if (!el || !scroller) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--p", "1");
      return;
    }

    let frame = 0;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // 0 when the block enters at 85% of the viewport, 1 once it reaches 35%.
      const progress = (vh * 0.85 - rect.top) / (vh * 0.5 + rect.height * 0.6);
      el.style.setProperty("--p", String(Math.min(1, Math.max(0, progress))));
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };

    update();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <Tag
      ref={ref}
      className={cn("tc-scrub", className)}
      style={{ "--n": words.length } as CSSProperties}
    >
      {words.map((word, i) => (
        <span key={i} style={{ "--w": i } as CSSProperties}>
          {word}{" "}
        </span>
      ))}
    </Tag>
  );
}
