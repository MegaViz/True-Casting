"use client";

/**
 * Footer brand sign-off: the name set full-width, with a casting viewfinder
 * between the words showing who gets cast (actor, influencer, crew). Letters
 * light up one by one on arrival and a warm spotlight follows the pointer.
 * Decorative, so hidden from assistive tech. Styles: `.tc-cast*` in landing.css.
 */
import {
  type CSSProperties,
  Fragment,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import type { LandingMediaId } from "@/app/(landing)/utils/media";
import { project } from "@/config/project";

const FRAMES: readonly { role: string; mediaId: LandingMediaId }[] = [
  { role: "Actor", mediaId: "IMG-CAT-02" },
  { role: "Influencer", mediaId: "IMG-CAT-01" },
  { role: "Crew", mediaId: "IMG-CAT-09" },
];

const WORDS = project.name.split(" ");

function Word({ word, offset }: { word: string; offset: number }) {
  return (
    <span className="tc-cast-word">
      {Array.from(word, (char, i) => (
        <span
          key={i}
          className={char === "i" ? "tc-cast-char tc-cast-i" : "tc-cast-char"}
          style={{ "--i": offset + i } as CSSProperties}
        >
          {/* Dotless i: CSS draws the dot as the gold lamp from the logo. */}
          {char === "i" ? "ı" : char}
        </span>
      ))}
    </span>
  );
}

export function FooterWordmark() {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // Starts lit so the name is readable before hydration.
  const [live, setLive] = useState(true);
  const [active, setActive] = useState(0);

  useEffect(() => {
    // The band is sticky under the footer, so watch the container's bottom edge instead.
    const edge = ref.current?.nextElementSibling;
    if (!edge) return;
    const observer = new IntersectionObserver(([entry]) => {
      setLive(Boolean(entry?.isIntersecting));
    });
    observer.observe(edge);
    return () => observer.disconnect();
  }, []);

  // One pass through the frames on arrival, then it rests on the first.
  useEffect(() => {
    if (
      !live ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    let step = 0;
    timer.current = window.setInterval(() => {
      step += 1;
      setActive(step % FRAMES.length);
      if (step === FRAMES.length) window.clearInterval(timer.current);
    }, 1200);
    return () => window.clearInterval(timer.current);
  }, [live]);

  const pick = (index: number) => {
    window.clearInterval(timer.current);
    setActive(index);
  };

  const moveLight = (event: PointerEvent<HTMLDivElement>) => {
    const { currentTarget: el, clientX, clientY } = event;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--x", `${clientX - rect.left}px`);
    el.style.setProperty("--y", `${clientY - rect.top}px`);
  };

  return (
    <>
      <div
        ref={ref}
        aria-hidden="true"
        data-live={live}
        onPointerMove={moveLight}
        className="tc-cast sticky bottom-0 z-10 w-full overflow-hidden border-t border-white/5 bg-[#07060B]"
      >
        <div className="mx-auto w-full max-w-[1360px] px-6 sm:px-8 lg:px-12">
          <div className="tc-cast-measure">
            <div className="tc-cast-line font-display">
              {WORDS.map((word, w) => (
                <Fragment key={word}>
                  <Word
                    word={word}
                    offset={WORDS.slice(0, w).join("").length}
                  />
                  {w === 0 && (
                    <span className="tc-cast-frames">
                      {FRAMES.map((frame, i) => (
                        <span
                          key={frame.role}
                          className="tc-cast-frame"
                          data-active={i === active}
                          onPointerEnter={() => pick(i)}
                        >
                          <LandingMedia
                            id={frame.mediaId}
                            variant="backdrop"
                            sizes="160px"
                          />
                          <span className="tc-cast-role">{frame.role}</span>
                        </span>
                      ))}
                    </span>
                  )}
                </Fragment>
              ))}
            </div>
          </div>
        </div>
        <div className="tc-cast-light" />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 h-16 w-px"
      />
    </>
  );
}
